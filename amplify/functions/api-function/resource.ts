import { defineFunction } from "@aws-amplify/backend";

export const myApiFunction = defineFunction({
  name: "api-function",
  runtime: 20, // Use Node.js 20 (LTS)
  resourceGroupName: "api-stack", // Assign to api-stack to avoid circular dependency
  environment: {
    // Bucket name will be injected at runtime by Amplify
  }
});
