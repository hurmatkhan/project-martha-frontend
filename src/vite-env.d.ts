/// <reference types="vite/client" />
// This file is for custom type declarations, such as importing CSS or JSON files in a TypeScript project. 
// It allows imports of CSS modules and JSON files without TypeScript errors (build errors in pipeline).
declare module '*.css' {
  const content: Record<string, string>;
  export default content;
}


declare module '*.json' {
  const value: Record<string, unknown>; // ES lint doesn't allow 'any', but 'unknown' was too strict for our use case. 
  export default value;
}
