import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { storage } from './storage/resource';
import { myApiFunction } from './functions/api-function/resource';
import * as apigatewayv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as iam from 'aws-cdk-lib/aws-iam';
import { CfnOutput } from 'aws-cdk-lib';

/**
 * @see https://docs.amplify.aws/react/build-a-backend/ to add storage, functions, and more
 */
const backend = defineBackend({
  auth,
  storage,
  myApiFunction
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
const storageBucket = backend.storage.resources.bucket;
storageBucket.grantReadWrite(backend.myApiFunction.resources.lambda);

// Output the API endpoint
new CfnOutput(apiStack, "HttpApiUrl", {
  value: `https://${httpApi.ref}.execute-api.${apiStack.region}.amazonaws.com`,
});