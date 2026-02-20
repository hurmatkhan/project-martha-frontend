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
  }, [user?.username]);

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>Martha Drive</h2>
        </div>
        <nav className="sidebar-nav">
          <button
            className={`menu-item ${activeTab === 'storage' ? 'active' : ''}`}
            onClick={() => setActiveTab('storage')}
          >
            <span className="menu-icon">📁</span>
            <span className="menu-label">Storage</span>
          </button>
          {isAdmin && (
            <button
              className={`menu-item ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <span className="menu-icon">⚙️</span>
              <span className="menu-label">Admin</span>
            </button>
          )}
        </nav>
      </aside>
      <main className="main-content">
        <div className="header">
          <h1>{`Hello ${displayName || user?.username || 'User'}`}</h1>
          <Button onClick={signOut}>Sign out</Button>
        </div>
        <div className="content-area">
          {activeTab === 'storage' && <StorageBrowser />}
          {activeTab === 'admin' && isAdmin && <AdminPanel />}
        </div>
      </main>
    </div>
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
