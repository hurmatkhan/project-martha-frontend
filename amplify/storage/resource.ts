import { defineStorage } from '@aws-amplify/backend';

// Single storage bucket with user-friendly folder structure
export const storage = defineStorage({
  name: 'hoodo-docs',
  isDefault: true,
   access: (allow) => ({
    'Shared/*': [
        allow.authenticated.to(['read', 'write', 'delete']),
    ],
    'My Files/{entity_id}/*': [
        allow.entity('identity').to(['read', 'write', 'delete'])
    ]
   })
});



