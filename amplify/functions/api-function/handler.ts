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
  console.log("=== HANDLER START ===");
  console.log("Full event:", JSON.stringify(event, null, 2));

  // Route based on path
  const path = event.rawPath || event.requestContext?.http?.path;
  console.log("Resolved path:", path);
  console.log("Query parameters:", event.queryStringParameters);
  console.log("Path parameters:", event.pathParameters);
  
  // Handle /users endpoint for admin panel
  if (path === '/users') {
    console.log(">>> Routing to handleListUsers()");
    return await handleListUsers();
  }

  // Default /hello endpoint
  console.log(">>> Routing to handleHello() (default)");
  return await handleHello();
};

async function handleListUsers() {
  console.log("--- handleListUsers() START ---");
  try {
    const userPoolId = process.env.AMPLIFY_AUTH_USERPOOL_ID;
    console.log("User Pool ID:", userPoolId);
    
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
    console.log("Users fetched:", listUsersResponse.Users?.length || 0);
    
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

    console.log("Returning users with groups, count:", usersWithGroups.length);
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
    console.error("!!! ERROR in handleListUsers !!!", error);
    console.error("Error details:", JSON.stringify(error, null, 2));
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
  console.log("--- handleHello() START ---");
  try {
    // Get bucket name from Amplify environment
    const bucketName = process.env.AMPLIFY_STORAGE_BUCKET_NAME;
    console.log("S3 Bucket Name:", bucketName);
    
    if (!bucketName) {
      console.error("!!! No bucket name configured !!!");
      return {
        statusCode: 500,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
        },
        body: JSON.stringify({ error: "Bucket name not configured" }),
      };
    }

    // Example: Upload a test file to lambda-test folder
    const uploadKey = "lambda-test/test-from-lambda.txt";
    console.log("Uploading to S3:", { bucket: bucketName, key: uploadKey });
    
    const uploadCommand = new PutObjectCommand({
      Bucket: bucketName,
      Key: uploadKey,
      Body: `Hello from Lambda! Timestamp: ${new Date().toISOString()}`,
      ContentType: "text/plain",
    });
    
    await s3Client.send(uploadCommand);
    console.log("✓ Upload successful:", uploadKey);

    // Example: List all top-level folders in the bucket (user folders)
    const prefix = "";
    console.log("Listing S3 top-level folders:", { bucket: bucketName, prefix });
    
    const listCommand = new ListObjectsV2Command({
      Bucket: bucketName,
      Prefix: prefix,
      Delimiter: "/", // List only top-level folders
      MaxKeys: 20,
    });
    
    const listResponse = await s3Client.send(listCommand);
    console.log("S3 List Response - KeyCount:", listResponse.KeyCount);
    console.log("S3 List Response - CommonPrefixes:", listResponse.CommonPrefixes);
    
    const folders = listResponse.CommonPrefixes?.map(p => p.Prefix) || [];
    console.log("User folders found:", folders.length);
    console.log("Folders:", folders);

    console.log("Preparing response with folder list");
    const response = {
      message: "Hello from Lambda + API!",
      bucketName,
      uploadedFile: uploadKey,
      userFolders: folders,
      note: "Users have individual folders at bucket root. Lambda can access all folders for admin/testing purposes."
    };
    console.log("Response body:", JSON.stringify(response, null, 2));
    
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
      body: JSON.stringify(response),
    };
  } catch (error) {
    console.error("!!! ERROR in handleHello !!!", error);
    console.error("Error type:", error instanceof Error ? error.constructor.name : typeof error);
    console.error("Error message:", error instanceof Error ? error.message : String(error));
    console.error("Error stack:", error instanceof Error ? error.stack : 'N/A');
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