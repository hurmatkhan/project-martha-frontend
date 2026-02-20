# Admin Panel Setup Guide

## Overview
An Admin tab has been added to the application that shows all users and their security groups. This tab is only visible to users in the `admin` security group.

## What Was Added

### Frontend Components
1. **AdminPanel Component** ([src/components/AdminPanel.tsx](src/components/AdminPanel.tsx))
   - Displays all users in a table format
   - Shows username, email, security groups, status, and creation date
   - Includes a refresh button to reload user data

2. **Tab Navigation** ([src/App.tsx](src/App.tsx))
   - Added tabs to switch between Storage and Admin views
   - Admin tab is only visible to users in the admin security group
   - Checks user's Cognito groups on authentication

### Backend Updates
1. **Lambda Handler** ([amplify/functions/api-function/handler.ts](amplify/functions/api-function/handler.ts))
   - Added `/users` endpoint to list all Cognito users
   - Fetches user groups for each user
   - Returns formatted user data with security information

2. **Backend Configuration** ([amplify/backend.ts](amplify/backend.ts))
   - Added GET /users route to API Gateway
   - Granted Lambda permissions to access Cognito User Pool
   - Added environment variable for User Pool ID

### Styling
- Added CSS for tab navigation ([src/App.css](src/App.css))
- Styled admin panel with responsive table ([src/components/AdminPanel.css](src/components/AdminPanel.css))

## Deployment Steps

### 1. Deploy the Backend
```bash
# Deploy the updated Amplify backend
npx ampx sandbox

# Or for production
npx ampx deploy
```

### 2. Get the API URL
After deployment, the backend will output the API Gateway URL. Look for output similar to:
```
HttpApiUrl = https://abc123xyz.execute-api.ca-west-1.amazonaws.com
```

### 3. Update the API URL
Edit [src/components/AdminPanel.tsx](src/components/AdminPanel.tsx) and replace the `API_URL` constant:
```typescript
const API_URL = 'https://your-actual-api-id.execute-api.ca-west-1.amazonaws.com';
```

### 4. Add Users to Admin Group

To grant admin access to a user:

**Option A: Using AWS Console**
1. Go to AWS Cognito Console
2. Navigate to your User Pool
3. Click "Groups" in the left sidebar
4. Select the "admin" group
5. Click "Add user to group"
6. Select the user and confirm

**Option B: Using AWS CLI**
```bash
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <your-user-pool-id> \
  --username <user-email> \
  --group-name admin
```

### 5. Test the Application
```bash
npm run dev
```

1. Sign in with a regular user - Admin tab should not be visible
2. Sign in with an admin user - Admin tab should appear
3. Click Admin tab to see all users and their security groups

## Security Notes

- The Admin tab is only shown to users in the admin group (frontend check)
- The backend Lambda function has permissions to read user data from Cognito
- Consider adding authorization checks in the Lambda function to ensure only admins can call the `/users` endpoint
- The API currently allows CORS from all origins (*) - restrict this in production

## Future Enhancements

Consider adding:
- Backend authorization check to verify caller is an admin
- Ability to add/remove users from groups
- User search and filtering
- Pagination for large user lists
- User status management (enable/disable)
- Audit logging for admin actions
