import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { S3Client, PutObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";

const s3Client = new S3Client();

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  console.log("event", event);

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
};
