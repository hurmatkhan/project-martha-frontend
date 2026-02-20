import {
  createAmplifyAuthAdapter,
  createStorageBrowser,
} from '@aws-amplify/ui-react-storage/browser';
import '@aws-amplify/ui-react-storage/styles.css';
import './App.css';
import './StorageBrowser.css';

import config from '../amplify_outputs.json';
import { Amplify } from 'aws-amplify';
import { Authenticator, Button, useAuthenticator } from '@aws-amplify/ui-react';
import { fetchAuthSession } from 'aws-amplify/auth';
import { useState, useEffect } from 'react';
import AdminPanel from './components/AdminPanel';

Amplify.configure(config);

const { StorageBrowser } = createStorageBrowser({
  config: createAmplifyAuthAdapter(),
});

type Tab = 'storage' | 'admin';

function AuthenticatedContent() {
  const { user, signOut } = useAuthenticator();
  const [displayName, setDisplayName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('storage');

  useEffect(() => {
    if (user) {
      console.log('User changed, fetching session for:', user.username);
      fetchAuthSession().then(session => {
        console.log('Auth session:', session);
        console.log('Identity ID:', session.identityId);
        
        const email = session.tokens?.idToken?.payload?.email as string;
        if (email) {
          const name = email.split('@')[0];
          setDisplayName(name);
        }
        
        const groups = session.tokens?.accessToken?.payload['cognito:groups'] as string[] | undefined;
        const hasAdminAccess = groups?.includes('admin') || false;
        setIsAdmin(hasAdminAccess);
      }).catch(error => {
        console.error('Error fetching auth session:', error);
      });
    }
  }, [user]);

  return (
    <>
      <div className="header">
        <h1>{`Hello ${displayName || user?.username || 'User'}`}</h1>
        <div className="header-actions">
          <nav className="tabs">
            <button 
              className={`tab ${activeTab === 'storage' ? 'active' : ''}`}
              onClick={() => setActiveTab('storage')}
            >
              Storage
            </button>
            {isAdmin && (
              <button 
                className={`tab ${activeTab === 'admin' ? 'active' : ''}`}
                onClick={() => setActiveTab('admin')}
              >
                Admin
              </button>
            )}
          </nav>
          <Button onClick={signOut}>Sign out</Button>
        </div>
      </div>
      <div className="content">
        {activeTab === 'storage' && <StorageBrowser />}
        {activeTab === 'admin' && isAdmin && <AdminPanel />}
      </div>
    </>
  );
}

function App() {
  return (
    <Authenticator>
      <AuthenticatedContent />
    </Authenticator>
  );
}

export default App;
