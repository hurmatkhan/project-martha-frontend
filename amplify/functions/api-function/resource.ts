import { defineFunction } from "@aws-amplify/backend";

export const myApiFunction = defineFunction({
  name: "api-function",
  resourceGroupName: "api-stack", // Assign to api-stack to avoid circular dependency
  environment: {
    // Bucket name will be injected at runtime by Amplify
  }
});
