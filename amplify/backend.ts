/*
This file defines the backend configuration for the Amplify project, including authentication, storage, and API functions. It uses the `defineBackend` function from the Amplify backend library to set up resources such as Cognito User Pools for authentication, S3 buckets for storage, and Lambda functions for API endpoints. The code also configures an API Gateway to expose the Lambda function as an HTTP API with specific routes and permissions. This setup allows for a secure and scalable backend infrastructure that can handle user authentication, file storage, and API requests effectively.

For debugging: - Check CloudWatch Logs for the Lambda function to see detailed logs of API requests and errors.
- "curl https://your-api-url.execute-api.region.amazonaws.com/hello" to test the API endpoint directly. It should return a response from the Lambda function. If it returns an error, check the Lambda logs for details. (Need details of the stack you are deploying to get the exact URL)
- Use the AWS Console to verify that the API Gateway routes are correctly set up and that the Lambda function has the necessary permissions.
- Ensure that environment variables (like User Pool ID) are correctly configured in the Lambda function.
*/
import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { myApiFunction } from './functions/api-function/resource';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as apigatewayv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as iam from 'aws-cdk-lib/aws-iam';
import { CfnOutput, Stack } from 'aws-cdk-lib';

/**
 * @see https://docs.amplify.aws/react/build-a-backend/ to add storage, functions, and more
 */
const backend = defineBackend({
  auth,
  myApiFunction
});

// Import the existing hoodo-documents S3 bucket (ca-central-1 region)
const authStack = backend.auth.resources.userPool.stack;
const bucket = s3.Bucket.fromBucketName(authStack, 'ExistingHoodoDocsBucket', 'hoodo-documents');

// Configure Cognito Identity Pool access to the S3 bucket
// Grant authenticated users access to the bucket based on folder patterns
const authenticatedRole = backend.auth.resources.authenticatedUserIamRole;

// Authenticated users can access their own folder directly at bucket root:
// - {cognito-identity-id}/* (each user's folder)
authenticatedRole.addToPrincipalPolicy(
  new iam.PolicyStatement({
    effect: iam.Effect.ALLOW,
    actions: [
      's3:GetObject',
      's3:PutObject',
      's3:DeleteObject',
    ],
    resources: [
      `arn:aws:s3:::hoodo-documents/\${cognito-identity.amazonaws.com:sub}/*`,
    ],
  })
);

// Allow authenticated users to list objects in the bucket
// Note: Users can list bucket contents but can only access files in their own folder
// The GetObject/PutObject permissions above enforce folder-level access
authenticatedRole.addToPrincipalPolicy(
  new iam.PolicyStatement({
    effect: iam.Effect.ALLOW,
    actions: ['s3:ListBucket'],
    resources: ['arn:aws:s3:::hoodo-documents'],
  })
);

// Add storage configuration to amplify_outputs.json
backend.addOutput({
  storage: {
    aws_region: 'ca-central-1',
    bucket_name: 'hoodo-documents',
  },
});

// Get the stack where the function is defined
const apiStack = backend.myApiFunction.resources.lambda.stack;

const httpApi = new apigatewayv2.CfnApi(apiStack, "HttpApi", {
  name: "myHttpApi",
  protocolType: "HTTP",
  corsConfiguration: {
    allowOrigins: ["*"],
    allowMethods: ["GET", "POST", "PUT", "DELETE"],
    allowHeaders: ["*"],
  },
});

// Create integration between API Gateway and Lambda
const integration = new apigatewayv2.CfnIntegration(
  apiStack,
  "LambdaIntegration",
  {
    apiId: httpApi.ref,
    integrationType: "AWS_PROXY",
    integrationUri: backend.myApiFunction.resources.lambda.functionArn,
    payloadFormatVersion: "2.0",
  }
);

// Create route: GET /hello
const route = new apigatewayv2.CfnRoute(apiStack, "HelloRoute", {
  apiId: httpApi.ref,
  routeKey: "GET /hello",
  target: `integrations/${integration.ref}`,
});

// Create route: GET /users for admin panel
const usersRoute = new apigatewayv2.CfnRoute(apiStack, "UsersRoute", {
  apiId: httpApi.ref,
  routeKey: "GET /users",
  target: `integrations/${integration.ref}`,
});

// Create default stage
const stage = new apigatewayv2.CfnStage(apiStack, "DefaultStage", {
  apiId: httpApi.ref,
  stageName: "$default",
  autoDeploy: true,
});

// Grant API Gateway permission to invoke Lambda
backend.myApiFunction.resources.lambda.addPermission("ApiGatewayInvoke", {
  principal: new iam.ServicePrincipal("apigateway.amazonaws.com"),
  sourceArn: `arn:aws:execute-api:${apiStack.region}:${apiStack.account}:${httpApi.ref}/*/*`,
});

// Grant Lambda permission to access the S3 bucket
bucket.grantReadWrite(backend.myApiFunction.resources.lambda);

// Grant Lambda permission to list users in Cognito User Pool
backend.myApiFunction.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    effect: iam.Effect.ALLOW,
    actions: [
      'cognito-idp:ListUsers',
      'cognito-idp:AdminListGroupsForUser',
      'cognito-idp:AdminGetUser',
    ],
    resources: [backend.auth.resources.userPool.userPoolArn],
  })
);

// Add environment variable for User Pool ID
backend.myApiFunction.addEnvironment('AMPLIFY_AUTH_USERPOOL_ID', backend.auth.resources.userPool.userPoolId);

// Add environment variable for Storage Bucket Name
backend.myApiFunction.addEnvironment('AMPLIFY_STORAGE_BUCKET_NAME', 'hoodo-documents');

// Output the API endpoint
new CfnOutput(apiStack, "HttpApiUrl", {
  value: `https://${httpApi.ref}.execute-api.${apiStack.region}.amazonaws.com`,
});