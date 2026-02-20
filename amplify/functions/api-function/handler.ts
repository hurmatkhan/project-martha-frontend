import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { S3Client, PutObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { 
  CognitoIdentityProviderClient, 
  ListUsersCommand,
  AdminListGroupsForUserCommand
} from "@aws-sdk/client-cognito-identity-provider";

const s3Client = new S3Client();
const cognitoClient = new CognitoIdentityProviderClient();

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  console.log("event", event);

  // Route based on path
  const path = event.rawPath || event.requestContext?.http?.path;
  
  // Handle /users endpoint for admin panel
  if (path === '/users') {
    return await handleListUsers();
  }

  // Default /hello endpoint
  return await handleHello();
};

async function handleListUsers() {
  try {
    const userPoolId = process.env.AMPLIFY_AUTH_USERPOOL_ID;
    
    if (!userPoolId) {
      return {
        statusCode: 500,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
        },
        body: JSON.stringify({ error: "User pool not configured" }),
      };
    }

    // List all users in the user pool
    const listUsersCommand = new ListUsersCommand({
      UserPoolId: userPoolId,
      Limit: 60, // Maximum per request
    });
    
    const listUsersResponse = await cognitoClient.send(listUsersCommand);
    
    // Get groups for each user
    const usersWithGroups = await Promise.all(
      (listUsersResponse.Users || []).map(async (user: any) => {
        const username = user.Username!;
        
        // Get user's groups
        let groups: string[] = [];
        try {
          const groupsCommand = new AdminListGroupsForUserCommand({
            UserPoolId: userPoolId,
            Username: username,
          });
          const groupsResponse = await cognitoClient.send(groupsCommand);
          groups = (groupsResponse.Groups || []).map((g: any) => g.GroupName!);
        } catch (err) {
          console.error(`Error fetching groups for ${username}:`, err);
        }
        
        // Extract email and other attributes
        const email = user.Attributes?.find((attr: any) => attr.Name === 'email')?.Value || '';
        
        return {
          username,
          email,
          groups,
          status: user.UserStatus,
          createdAt: user.UserCreateDate?.toISOString() || '',
          enabled: user.Enabled,
        };
      })
    );

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
      body: JSON.stringify({ 
        users: usersWithGroups,
        count: usersWithGroups.length
      }),
    };
  } catch (error) {
    console.error("Error listing users:", error);
    return {
      statusCode: 500,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
      body: JSON.stringify({ error: String(error) }),
    };
  }
}

async function handleHello() {
  try {
    // Get bucket name from Amplify environment
    const bucketName = process.env.AMPLIFY_STORAGE_BUCKET_NAME;
    
    if (!bucketName) {
      return {
        statusCode: 500,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
        },
        body: JSON.stringify({ error: "Bucket name not configured" }),
      };
    }

    // Example: Upload a test file to Shared folder
    const uploadCommand = new PutObjectCommand({
      Bucket: bucketName,
      Key: "Shared/test-from-lambda.txt",
      Body: `Hello from Lambda! Timestamp: ${new Date().toISOString()}`,
      ContentType: "text/plain",
    });
    
    await s3Client.send(uploadCommand);

    // Example: List files in Shared folder
    const listCommand = new ListObjectsV2Command({
      Bucket: bucketName,
      Prefix: "Shared/",
    });
    
    const listResponse = await s3Client.send(listCommand);
    const files = listResponse.Contents?.map(obj => obj.Key) || [];

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
      body: JSON.stringify({ 
        message: "Hello from Lambda + API!",
        bucketName,
        uploadedFile: "Shared/test-from-lambda.txt",
        filesInShared: files
      }),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
      body: JSON.stringify({ error: String(error) }),
    };
  }
}