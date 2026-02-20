import { defineStorage } from '@aws-amplify/backend';

// Single storage bucket with user-friendly folder structure
export const storage = defineStorage({
  name: 'hoodo-docs',
  isDefault: true,
   access: (allow) => ({
    'Shared/*': [
        allow.authenticated.to(['get', 'write', 'delete', 'list']),
        allow.groups(['admin']).to(['get', 'write', 'delete', 'list'])
    ],
    'My Files/{entity_id}/*': [
        allow.entity('identity').to(['get', 'write', 'delete', 'list']),
        allow.groups(['admin']).to(['get', 'write', 'delete', 'list'])
    ]
   })
});



