import { useState, useEffect } from 'react';
import { fetchAuthSession } from 'aws-amplify/auth';
import './AdminPanel.css';

interface User {
  username: string;
  email: string;
  groups: string[];
  status: string;
  createdAt: string;
}

// The API URL from CloudFormation output
const API_URL = 'https://zys36vtcb3.execute-api.ca-west-1.amazonaws.com';

export default function AdminPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Get the auth token
      const session = await fetchAuthSession();
      const idToken = session.tokens?.idToken?.toString();
      
      // Call the backend API to get users
      const response = await fetch(`${API_URL}/users`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.users) {
        setUsers(data.users);
      }
    } catch (err: unknown) {
      console.error('Error fetching users:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch users');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-panel">
        <h2>Admin Panel - User Management</h2>
        <div className="loading">Loading users...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-panel">
        <h2>Admin Panel - User Management</h2>
        <div className="error">
          <p>Error: {error}</p>
          <button onClick={fetchUsers}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-panel">
      <h2>Admin Panel - User Management</h2>
      <div className="users-table-container">
        <table className="users-table">
          <thead>
            <tr>
              <th>Username</th>
              <th>Email</th>
              <th>Security Groups</th>
              <th>Status</th>
              <th>Created At</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center' }}>
                  No users found
                </td>
              </tr>
            ) : (
              users.map((user) => (
                <tr key={user.username}>
                  <td>{user.username}</td>
                  <td>{user.email}</td>
                  <td>
                    <div className="groups">
                      {user.groups && user.groups.length > 0 ? (
                        user.groups.map((group) => (
                          <span key={group} className={`group-badge ${group}`}>
                            {group}
                          </span>
                        ))
                      ) : (
                        <span className="group-badge default">user</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`status-badge ${user.status?.toLowerCase()}`}>
                      {user.status}
                    </span>
                  </td>
                  <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <button className="refresh-button" onClick={fetchUsers}>
        Refresh Users
      </button>
    </div>
  );
}
