import {
  createAmplifyAuthAdapter,
  createStorageBrowser,
} from '@aws-amplify/ui-react-storage/browser';
import '@aws-amplify/ui-react-storage/styles.css';
import './App.css';

import config from '../amplify_outputs.json';
import { Amplify } from 'aws-amplify';
import { Authenticator, Button } from '@aws-amplify/ui-react';
import { fetchAuthSession } from 'aws-amplify/auth';
import { useState, useEffect } from 'react';

Amplify.configure(config);

const { StorageBrowser } = createStorageBrowser({
  config: createAmplifyAuthAdapter({
    displayName: {
      storageListObjects: ({ bucket }) => {
        // Map bucket names to friendly display names
        if (bucket.includes('hoodo-docs')) {
          return 'My Drive';
        }
        return bucket;
      },
      storageListLocations: ({ locationPath }) => {
        // Map folder paths to friendly names
        if (locationPath.startsWith('Shared/')) {
          return 'Shared Files';
        }
        if (locationPath.startsWith('My Files/')) {
          return 'My Files';
        }
        return locationPath;
      },
    },
  }),
});

function App() {
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    // Get user attributes for a friendly display name
    fetchAuthSession().then(session => {
      const email = session.tokens?.idToken?.payload?.email as string;
      if (email) {
        setDisplayName(email.split('@')[0]); // Use email prefix as display name
      }
    });
  }, []);

  return (
    <Authenticator>
      {({ signOut, user }) => (
        <>
          <div className="header">
            <h1>{`Hello ${displayName || user?.username || 'User'}`}</h1>
            <Button onClick={signOut}>Sign out</Button>
          </div>
          <StorageBrowser />
        </>
      )}
    </Authenticator>
  );
}

export default App;
