/// <reference types="react-scripts" />

declare module '*.css' {
  const content: Record<string, string>;
  export default content;
}

declare module '@aws-amplify/ui-react-storage/styles.css';