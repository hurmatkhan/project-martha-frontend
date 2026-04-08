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
import { list, getUrl } from 'aws-amplify/storage';
import { useState, useEffect, useRef } from 'react';
import AdminPanel from './components/AdminPanel';
import logo from './assets/hoodo_operations_thumbnail.jfif';

// Type definitions
interface StorageManager {
  currentPrefix?: string;
  currentPath?: string;
  location?: string;
}

interface WindowWithStorage extends Window {
  amplifyStorageManager?: StorageManager;
  fetchCallCount?: number;
  s3Calls?: Array<{type: string; prefix?: string; delimiter?: string; timestamp: number; url: string}>;
  inspectStorageConfig?: () => void;
}

Amplify.configure(config);

// Log Amplify storage configuration
console.log('=== AMPLIFY CONFIGURATION ===');
console.log('Config:', config);
console.log('Storage config:', config.storage);
console.log('Auth config:', config.auth);
console.log('==============================');

// Intercept fetch to log S3 API calls
console.log('🔧 Installing fetch interceptor for S3 API logging...');
const originalFetch = window.fetch;
let fetchCallCount = 0;
(window as unknown as Record<string, unknown>).fetchCallCount = 0; // Make it globally accessible
(window as unknown as Record<string, unknown>).s3Calls = []; // Store S3 call details

window.fetch = async (...args: Parameters<typeof window.fetch>) => {
  fetchCallCount++;
  (window as unknown as Record<string, unknown>).fetchCallCount = fetchCallCount;
  const [url, options] = args;
  const urlString = typeof url === 'string' ? url : url.toString();
  
  // Log ALL fetches briefly
  if (fetchCallCount <= 20 || urlString.includes('s3') || urlString.includes('amazonaws')) {
    console.log(`📡 Fetch #${fetchCallCount}:`, urlString.substring(0, 150));
  }
  
  // Check if this is an S3 API call - expanded patterns
  if (urlString.includes('.s3.') || 
      urlString.includes('s3.amazonaws.com') || 
      urlString.includes('s3-') ||
      urlString.includes('/s3/') ||
      urlString.toLowerCase().includes('bucket')) {
    console.log('🌐 === S3 API CALL ===');
    console.log('URL:', urlString);
    console.log('Method:', options?.method);
    
    // Try to extract the bucket and prefix from the URL
    const urlObj = new URL(urlString);
    console.log('S3 Bucket (from host):', urlObj.hostname);
    console.log('S3 Path:', urlObj.pathname);
    console.log('S3 Query params:', urlObj.searchParams.toString());
    
    // Check for list-type parameter (indicates ListObjectsV2)
    const listType = urlObj.searchParams.get('list-type');
    const prefix = urlObj.searchParams.get('prefix');
    const delimiter = urlObj.searchParams.get('delimiter');
    
    if (listType === '2') {
      console.log('📋 ListObjectsV2 operation detected!');
      console.log('  Prefix:', prefix || '(root)');
      console.log('  Delimiter:', delimiter || '(none)');
      
      // Store for later analysis
      ((window as unknown as Record<string, unknown>).s3Calls as unknown[]).push({
        type: 'ListObjectsV2',
        prefix: prefix,
        delimiter: delimiter,
        timestamp: Date.now(),
        url: urlString
      });
    }
    
    console.log('Request headers:', options?.headers);
    console.log('======================');
  }
  
  const response = await originalFetch(...args);
  
  // Log S3 responses too
  if (urlString.includes('.s3.') || urlString.includes('s3.amazonaws.com')) {
    console.log('📥 === S3 API RESPONSE ===');
    console.log('Status:', response.status, response.statusText);
    console.log('Response headers:', Object.fromEntries(response.headers.entries()));
    
    if (!response.ok) {
      console.error('❌ S3 API call FAILED!');
      const clonedResponse = response.clone();
      try {
        const errorText = await clonedResponse.text();
        console.error('Error body:', errorText);
      } catch {
        console.error('Could not read error body');
      }
    } else {
      console.log('✅ S3 API call succeeded');
    }
    console.log('==========================');
  }
  
  return response;
};

// Monitor for any unhandled errors
console.log('🔧 Installing error listeners...');
window.addEventListener('error', (event) => {
  console.error('❌ WINDOW ERROR:', event.error);
  console.error('Error message:', event.message);
  console.error('Error filename:', event.filename);
  console.error('Error line:', event.lineno);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('❌ UNHANDLED PROMISE REJECTION:', event.reason);
  console.error('Promise:', event.promise);
});

console.log('✅ Fetch interceptor and error handlers installed!');

// Also intercept XMLHttpRequest in case that's being used
const originalXHROpen = XMLHttpRequest.prototype.open;
const originalXHRSend = XMLHttpRequest.prototype.send;

XMLHttpRequest.prototype.open = function(method: string, url: string | URL, async: boolean = true, username?: string | null, password?: string | null) {
  (this as unknown as Record<string, unknown>)._url = url;
  (this as unknown as Record<string, unknown>)._method = method;
  console.log(`📡 XHR open: ${method} ${url}`);
  return originalXHROpen.call(this, method, url, async, username, password);
};

XMLHttpRequest.prototype.send = function(body?: Document | XMLHttpRequestBodyInit | null) {
  const url = String((this as unknown as Record<string, unknown>)._url || '');
  if (url.includes('.s3.') || url.includes('s3.amazonaws.com')) {
    console.log('🌐 === S3 XHR REQUEST ===');
    console.log('Method:', (this as unknown as Record<string, unknown>)._method);
    console.log('URL:', url);
    console.log('==========================');
  }
  return originalXHRSend.call(this, body);
};

console.log('✅ XHR interceptor installed!');

// Helper to inspect storage configuration
(window as unknown as Record<string, unknown>).inspectStorageConfig = () => {
  console.log('=== STORAGE BROWSER CONFIGURATION ===');
  console.log('Storage config from amplify_outputs:', config.storage);
  console.log('Bucket regions:', config.storage?.bucket_name);
  
  fetchAuthSession().then(session => {
    console.log('Current identityId:', session.identityId);
    console.log('Expected user folder prefix:', `${session.identityId}/`);
    console.log('======================================');
  });
};

console.log('💡 Tip: Run window.inspectStorageConfig() to see storage configuration');

// Create StorageBrowser with default configuration
const { StorageBrowser } = createStorageBrowser({
  config: createAmplifyAuthAdapter(),
});

console.log('✅ StorageBrowser created');

type Tab = 'storage' | 'admin' | 'emailAgent';

function AuthenticatedContent() {
  const { user, signOut } = useAuthenticator();
  const [displayName, setDisplayName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('storage');
  const [currentFolder, setCurrentFolder] = useState('');
  const storageBrowserRef = useRef<HTMLDivElement>(null);
  const [identityId, setIdentityId] = useState<string>('');
  const [showMyFiles, setShowMyFiles] = useState(true); // Start in user's folder by default
  const [privateFiles, setPrivateFiles] = useState<Array<{path: string; isFolder?: boolean; size?: number | null; lastModified?: number | null; eTag?: string}>>([]);
  const [loading, setLoading] = useState(false);
  const [currentPrivatePath, setCurrentPrivatePath] = useState<string>('');
  const [agentLogs, setAgentLogs] = useState<Array<{timestamp: string; level: string; message: string; agentId: string}>>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Monitor folder navigation changes
  
useEffect(() => {
  console.log("=== SETTING UP FOLDER NAVIGATION OBSERVERS ===");
  
  const observer = new MutationObserver(() => {
    console.log("=== FOLDER NAVIGATION DETECTED (DOM Change) ===");
    
    // Try to get the current path from the storage browser
    const storageBrowser = document.querySelector('[data-amplify-storage-browser]');
    console.log("Storage browser element:", storageBrowser);
    
    // Check for navigation breadcrumbs
    const breadcrumb = document.querySelector('[role="navigation"], .amplify-breadcrumbs, [aria-label*="breadcrumb"]');
    console.log("Breadcrumb element:", breadcrumb);
    
    // Try to find the current folder from various sources
    const pathElements = document.querySelectorAll('[data-path], [data-key], [aria-current="page"]');
    console.log("Path elements found:", pathElements.length);
    
    let detectedPath = '';
    pathElements.forEach((el, idx) => {
      const elData = {
        tagName: el.tagName,
        textContent: el.textContent,
        dataset: (el as HTMLElement).dataset,
        attributes: Array.from(el.attributes).map(attr => `${attr.name}="${attr.value}"`),
      };
      console.log(`  Path element ${idx}:`, elData);
      
      // Try to extract path from data attributes
      if ((el as HTMLElement).dataset.path) {
        detectedPath = (el as HTMLElement).dataset.path || '';
      }
      if ((el as HTMLElement).dataset.key) {
        detectedPath = (el as HTMLElement).dataset.key || '';
      }
    });
    
    // Check if we're in "My Files" vs root
    // Find buttons by checking their text content
    const allButtons = Array.from(document.querySelectorAll('button'));
    const myFilesButton = allButtons.find(btn => btn.textContent?.includes('My Files'));
    const sharedButton = allButtons.find(btn => btn.textContent?.includes('Shared'));
    console.log("My Files button:", myFilesButton, "Active:", myFilesButton?.getAttribute('aria-pressed') || myFilesButton?.getAttribute('data-active'));
    console.log("Shared button:", sharedButton, "Active:", sharedButton?.getAttribute('aria-pressed') || sharedButton?.getAttribute('data-active'));
    
    // Determine current location based on button states
    if (myFilesButton?.getAttribute('aria-pressed') === 'true' || myFilesButton?.classList.contains('active')) {
      detectedPath = detectedPath || 'My Files (private)';
    } else if (sharedButton?.getAttribute('aria-pressed') === 'true' || sharedButton?.classList.contains('active')) {
      detectedPath = detectedPath || 'Shared';
    }
    
    // Try to get the prefix from the storage manager
    const storageManager = (window as WindowWithStorage).amplifyStorageManager;
    if (storageManager) {
      console.log("Storage Manager state:", {
        currentPrefix: storageManager.currentPrefix,
        currentPath: storageManager.currentPath,
        location: storageManager.location,
      });
      if (storageManager.currentPrefix) {
        detectedPath = storageManager.currentPrefix;
      }
    }
    
    // Check the URL or hash
    console.log("Current URL:", window.location.href);
    console.log("Current hash:", window.location.hash);
    console.log("Current pathname:", window.location.pathname);
    
    console.log("Final detected path:", detectedPath);
    if (detectedPath) {
      setCurrentFolder(detectedPath);
    }
    
    console.log("===============================================");
  });

  // Observe the storage browser container
  const storageContainer = document.querySelector('[data-amplify-storage-browser], .storage-container, main');
  if (storageContainer) {
    console.log("✓ Found storage container, starting observer");
    observer.observe(storageContainer, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-path', 'data-key', 'aria-current'],
    });
  } else {
    console.warn("⚠ Storage container not found");
  }

  // Add click listeners to detect folder clicks
  const clickHandler = (e: Event): void => {
    const target = e.target as HTMLElement;
    
    // Check if it's a folder link button (with trailing slash)
    const buttonText = target.textContent || target.closest('button')?.textContent || '';
    const isMyFilesClick = buttonText.includes('My Files');
    const isSharedClick = buttonText.includes('Shared');
    const isFolderLink = buttonText.endsWith('/') && target.closest('button[variant="table-data"]');
    const isFolderClick = target.closest('button[data-type="folder"]') || 
                          target.closest('[role="button"][data-folder]') ||
                          target.closest('.amplify-storage-browser__folder');
    
    if (isMyFilesClick || isSharedClick || isFolderClick || isFolderLink) {
      console.log("=== FOLDER/LOCATION CLICKED ===");
      console.log("Clicked element:", target);
      console.log("Element text:", buttonText);
      console.log("Is folder link (table):", isFolderLink);
      console.log("Element attributes:", Array.from(target.attributes || []).map(attr => `${attr.name}="${attr.value}"`));
      console.log("Closest button:", target.closest('button'));
      console.log("Closest folder element:", target.closest('[data-type="folder"], [data-folder]'));
      
      // Check for "My Files" specific click
      if (isMyFilesClick) {
        console.log("🔵 🔵 🔵 'MY FILES' FOLDER LINK CLICKED! 🔵 🔵 🔵");
        console.log("Current user:", user);
        console.log("User sub/ID:", user?.userId || user?.username);
        
        // Log what SHOULD happen with user folder at bucket root
        fetchAuthSession().then(session => {
          console.log("Identity ID from session:", session.identityId);
          console.log("With simplified folder structure, should navigate to:");
          console.log("  → " + session.identityId + "/");
          console.log("⚠️ WATCHING FOR S3 API CALLS...");
        });
        
        // Wait and then check what actually happened
        setTimeout(() => {
          console.log("--- 500ms AFTER 'MY FILES' CLICK ---");
          console.log("📡 Total fetch calls so far:", (window as unknown as Record<string, unknown>).fetchCallCount);
          
          const allButtons2 = Array.from(document.querySelectorAll('button'));
          const myFilesBtn = allButtons2.find(btn => btn.textContent?.includes('My Files'));
          console.log("My Files button state:", {
            element: myFilesBtn,
            text: myFilesBtn?.textContent,
            ariaPressed: myFilesBtn?.getAttribute('aria-pressed'),
            classList: myFilesBtn?.className,
          });
          
          // Check breadcrumb for navigation change
          const breadcrumb = document.querySelector('.amplify-breadcrumbs');
          console.log("📍 Breadcrumb after click:", breadcrumb?.textContent);
          
          // Check for path indicators
          const pathEls = document.querySelectorAll('[data-path], [data-key], [data-prefix]');
          console.log("Path elements found:", pathEls.length);
          pathEls.forEach((el, i) => {
            console.log(`  Path element ${i}:`, {
              tag: el.tagName,
              text: el.textContent,
              data: (el as HTMLElement).dataset,
            });
          });
          
          // Check if we can find any elements showing the current location
          const locationElements = document.querySelectorAll('[class*="location"], [class*="breadcrumb"], [class*="path"]');
          console.log("Location-related elements:", locationElements.length);
          locationElements.forEach((el, i) => {
            if (i < 3) { // Just log first 3
              console.log(`  Location element ${i}:`, {
                tag: el.tagName,
                class: el.className,
                text: el.textContent?.substring(0, 100),
              });
            }
          });
          
          // Check for any loading indicators
          const loadingElements = document.querySelectorAll('[class*="loading"], [class*="spinner"], [role="progressbar"]');
          if (loadingElements.length > 0) {
            console.log("⏳ Loading indicators found:", loadingElements.length);
          }
          
          console.log("------------------------------------");
        }, 500);
        
        // Also check after 2 seconds in case S3 calls are slow
        setTimeout(() => {
          console.log("--- 2000ms AFTER 'MY FILES' CLICK (final check) ---");
          console.log("📡 Total fetch calls so far:", (window as unknown as Record<string, unknown>).fetchCallCount);
          
          // Show S3 calls made
          const s3Calls = ((window as unknown as Record<string, unknown>).s3Calls || []) as Array<{type: string; prefix?: string; delimiter?: string}>;
          if (s3Calls.length > 0) {
            console.log("🌐 === S3 CALLS MADE ===");
            s3Calls.forEach((call: {type: string; prefix?: string; delimiter?: string}, i: number) => {
              console.log(`  Call ${i + 1}:`, {
                type: call.type,
                prefix: call.prefix || '(root)',
                delimiter: call.delimiter
              });
            });
            console.log("========================");
            
            // Check the most recent call
            const lastCall = s3Calls[s3Calls.length - 1];
            console.log("📌 Most recent S3 call prefix:", lastCall.prefix || '(root)');
            
            fetchAuthSession().then(session => {
              const expectedPrefix = `${session.identityId}/`;
              console.log("📌 Expected prefix for 'My Files':", expectedPrefix);
              
              if (lastCall.prefix === expectedPrefix) {
                console.log("✅ Prefix is CORRECT!");
              } else {
                console.log("⚠️ Unexpected prefix:", lastCall.prefix);
                console.log("   Expected:", expectedPrefix);
              }
            });
          } else {
            console.log("⚠️ No S3 calls detected!");
          }
          
          const currentPath = window.location.pathname + window.location.hash;
          console.log("Current full path:", currentPath);
          
          const breadcrumb = document.querySelector('.amplify-breadcrumbs');
          console.log("📍 Final breadcrumb:", breadcrumb?.textContent);
          
          // Check if we're seeing files or still on folder view
          const fileElements = document.querySelectorAll('[data-type="file"], [class*="file"]');
          const folderElements = document.querySelectorAll('[data-type="folder"], [class*="folder"]');
          console.log("Files visible:", fileElements.length);
          console.log("Folders visible:", folderElements.length);
          
          // Log what folders are visible - THIS IS IMPORTANT!
          if (folderElements.length > 0) {
            console.log("🗂️ === FOLDERS CURRENTLY VISIBLE ===");
            const allButtons = Array.from(document.querySelectorAll('button'));
            const folderButtons = allButtons.filter(btn => 
              btn.textContent?.endsWith('/') && 
              btn.getAttribute('variant') === 'table-data'
            );
            folderButtons.forEach((btn, i) => {
              console.log(`  Folder ${i}:`, btn.textContent);
            });
            console.log("===================================");
            
            // Check if one of these folders matches the identity ID
            fetchAuthSession().then(session => {
              const identityId = session.identityId;
              console.log("🔍 Looking for folder matching identity ID:", identityId);
              const matchingFolder = folderButtons.find(btn => 
                btn.textContent?.includes(identityId || '')
              );
              if (matchingFolder) {
                console.log("✅ Found matching identity folder:", matchingFolder.textContent);
                console.log("❌ PROBLEM: StorageBrowser should have navigated INTO this folder automatically!");
                console.log("    But instead it's showing the parent 'My Files' folder with all identity folders");
              } else {
                console.log("⚠️ No folder matching identity ID found");
                console.log("    Expected folder name to contain:", identityId);
              }
            });
          }
          
          console.log("------------------------------------------------------");
        }, 2000);
      }
      
      if (isSharedClick) {
        console.log("📁 'SHARED' BUTTON CLICKED!");
      }
      
      console.log("===============================================");
    }
  };
  
  document.addEventListener('click', clickHandler, true);

  return () => {
    observer.disconnect();
    document.removeEventListener('click', clickHandler, true);
  };
}, [user]);

  useEffect(() => {
    if (user) {
      console.log('User changed, fetching session for:', user.username);
      fetchAuthSession().then(session => {
        console.log('Auth session:', session);
        console.log('Identity ID:', session.identityId);
        
        // Store identity ID for navigation
        if (session.identityId) {
          setIdentityId(session.identityId);
        }
        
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

  // Add custom "My Files" location to StorageBrowser home screen
  useEffect(() => {
    if (!identityId || activeTab !== 'storage' || showMyFiles) return;

    const injectMyFilesCard = () => {
      // Find the locations view table body
      const locationsView = document.querySelector('[data-testid="LOCATIONS_VIEW"]');
      if (!locationsView) return;

      const tableBody = locationsView.querySelector('tbody');
      if (!tableBody) return;

      // Check if we already injected the card
      if (tableBody.querySelector('[data-custom-location="my-files"]')) return;

      console.log('📁 Injecting custom "My Files" location card...');

      // Create a row for "My Files"
      const myFilesRow = document.createElement('tr');
      myFilesRow.className = 'amplify-table__row amplify-storage-browser__table-row';
      myFilesRow.setAttribute('data-custom-location', 'my-files');
      myFilesRow.style.cursor = 'pointer';

      myFilesRow.innerHTML = `
        <td class="amplify-table__td amplify-storage-browser__table-data-cell">
          <button class="amplify-button amplify-field-group__control amplify-button--link amplify-button--small amplify-storage-browser__table-button-data-cell" type="button" variant="table-data" style="text-decoration: underline;">
            My Files/
          </button>
        </td>
        <td class="amplify-table__td amplify-storage-browser__table-data-cell">
          <span class="amplify-text">Folder</span>
        </td>
        <td class="amplify-table__td amplify-storage-browser__table-data-cell">
          <span class="amplify-text">-</span>
        </td>
      `;

      // Add click handler to navigate to My Files
      const button = myFilesRow.querySelector('button');
      if (button) {
        button.addEventListener('click', (e) => {
          e.preventDefault();
          console.log('🚀 Navigating to My Files');
          setShowMyFiles(true);
        });
      }

      // Insert at the beginning (before Public)
      tableBody.insertBefore(myFilesRow, tableBody.firstChild);
      console.log('✅ Custom "My Files" location card injected');
    };

    // Try to inject immediately
    injectMyFilesCard();

    // Also watch for DOM changes in case StorageBrowser re-renders
    const observer = new MutationObserver(() => {
      injectMyFilesCard();
    });

    const mainContent = document.querySelector('.content-area');
    if (mainContent) {
      observer.observe(mainContent, {
        childList: true,
        subtree: true
      });
    }

    return () => observer.disconnect();
  }, [identityId, activeTab, showMyFiles]);

  // Fetch private files when showing My Files view
  useEffect(() => {
    if (!showMyFiles || !identityId) return;

    const fetchPrivateFiles = async () => {
      setLoading(true);
      try {
        const fullPath = `${identityId}/${currentPrivatePath}`;
        console.log('📁 Fetching private files from:', fullPath);
        
        // First, let's see ALL items (including from subfolders) to verify folders exist
        console.log('🔍 TEST 1: Listing ALL items recursively (without subpathStrategy)...');
        const allItemsResult = await list({
          path: fullPath,
          options: {
            listAll: true
          }
        });
        console.log('  - All items found:', allItemsResult.items?.length || 0);
        console.log('  - All items:', allItemsResult.items);
        
        // Now fetch with subpathStrategy to get folders separately
        console.log('🔍 TEST 2: Listing with subpathStrategy (should return folders in excludedSubpaths)...');
        const result = await list({
          path: fullPath,
          options: {
            listAll: true,
            subpathStrategy: {
              strategy: 'exclude'
            }
          }
        });

        console.log('✅ Private files fetched:', result);
        console.log('📊 Result breakdown:');
        console.log('  - items:', result.items);
        console.log('  - items count:', result.items?.length || 0);
        console.log('  - excludedSubpaths:', result.excludedSubpaths);
        console.log('  - excludedSubpaths count:', result.excludedSubpaths?.length || 0);
        // console.log('  - nextToken:', result.nextToken);
        
        // Separate folders and files
        const items = result.items || [];
        const folders: Array<{path: string; isFolder: boolean; size?: number | null; lastModified?: number | null; eTag?: string}> = [];
        const files: Array<{path: string; isFolder: boolean; size?: number | null; lastModified?: number | null; eTag?: string}> = [];
        
        console.log('🔍 Analyzing items for folders...');
        items.forEach((item: {path: string; eTag?: string}) => {
          console.log('  Item:', item);
          console.log('    - path:', item.path);
          console.log('    - eTag:', item.eTag);
          console.log('    - ends with /:', item.path.endsWith('/'));
          
          // Items ending with '/' or with eTag null are folders
          if (item.path.endsWith('/') || !item.eTag) {
            console.log('    ✓ This is a FOLDER');
            folders.push({ ...item, isFolder: true });
          } else {
            console.log('    ✓ This is a FILE');
            files.push({ ...item, isFolder: false });
          }
        });
        
        // Get excluded subpaths (folders)
        const excludedSubpaths = result.excludedSubpaths || [];
        console.log('🔍 Processing excludedSubpaths (these should be folders)...');
        excludedSubpaths.forEach((subpath: string) => {
          console.log('  Excluded subpath (folder):', subpath);
          folders.push({
            path: subpath,
            isFolder: true,
            size: undefined,
            lastModified: undefined
          });
        });
        
        // Sort: folders first, then files, both alphabetically
        folders.sort((a, b) => a.path.localeCompare(b.path));
        files.sort((a, b) => a.path.localeCompare(b.path));
        
        console.log('📋 FINAL RESULTS:');
        console.log(`  - Found ${folders.length} folders`);
        console.log(`  - Found ${files.length} files`);
        console.log('  - Folders:', folders.map(f => f.path));
        console.log('  - Files:', files.map(f => f.path));
        
        setPrivateFiles([...folders, ...files]);
      } catch (error) {
        console.error('❌ Error fetching private files:', error);
        setPrivateFiles([]);
      } finally {
        setLoading(false);
      }
    };

    fetchPrivateFiles();
  }, [showMyFiles, identityId, currentPrivatePath]);

  // Log when StorageBrowser is mounted/rendered
  useEffect(() => {
    if (activeTab === 'storage') {
      console.log('🎨 === STORAGE BROWSER TAB ACTIVE ===');
      console.log('StorageBrowser should now be rendering...');
      console.log('Checking for StorageBrowser in DOM...');
      
      setTimeout(() => {
        const storageBrowserElements = document.querySelectorAll('[class*="storage"], [class*="amplify"]');
        console.log('Storage-related elements in DOM:', storageBrowserElements.length);
        
        // Check for any error messages in the UI
        const errorElements = document.querySelectorAll('[class*="error"], [role="alert"]');
        if (errorElements.length > 0) {
          console.error('❌ ERROR ELEMENTS FOUND IN UI:', errorElements);
          errorElements.forEach((el, i) => {
            console.error(`  Error ${i}:`, el.textContent);
          });
        }
        
        // Look for the actual StorageBrowser component - try multiple selectors
        const storageBrowserRoot = document.querySelector('[data-amplify-storage-browser]') || 
                                   document.querySelector('[class*="StorageBrowser"]') ||
                                   document.querySelector('[class*="amplify-storage-browser"]') ||
                                   storageBrowserRef.current?.querySelector('[class*="amplify"]');
        console.log('StorageBrowser root element:', storageBrowserRoot);
        
        if (!storageBrowserRoot) {
          console.warn('⚠️ StorageBrowser root element NOT FOUND with standard selectors');
          console.log('Checking storageBrowserRef.current:', storageBrowserRef.current);
          console.log('storageBrowserRef.current children:', storageBrowserRef.current?.children);
        } else {
          console.log('✅ StorageBrowser root element found');
        }
        
        // Check for folder links in table (My Files/, Shared/)
        const folderLinks = Array.from(document.querySelectorAll('button')).filter(btn => 
          btn.textContent?.includes('My Files') || 
          btn.textContent?.includes('Shared')
        );
        console.log('📁 Folder links found:', folderLinks.length);
        folderLinks.forEach((btn, i) => {
          console.log(`  Folder link ${i}:`, {
            text: btn.textContent,
            className: btn.className,
            isTableData: btn.getAttribute('variant') === 'table-data',
            hasOnClick: !!btn.onclick,
          });
        });
        
        // Check breadcrumb to see current location
        const breadcrumb = document.querySelector('.amplify-breadcrumbs');
        if (breadcrumb) {
          console.log('🧭 Current breadcrumb:', breadcrumb.textContent);
        }
      }, 1000);
      
      console.log('======================================');
    }
  }, [activeTab]);

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="sidebar-header">
          <img src={logo} alt="Company Logo" className="logo" />
          <h2>Hoodo Drive</h2>
        </div>
        <nav className="sidebar-nav">
          <button
            className={`menu-item ${activeTab === 'storage' ? 'active' : ''}`}
            onClick={() => setActiveTab('storage')}
          >
            <span className="menu-icon">📁</span>
            <span className="menu-label">Storage</span>
          </button>
          <button
            className={`menu-item ${activeTab === 'emailAgent' ? 'active' : ''}`}
            onClick={() => setActiveTab('emailAgent')}
          >
            <span className="menu-icon">📧</span>
            <span className="menu-label">Email Agent Log (beta)</span>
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
          {activeTab === 'storage' && (
            <div ref={storageBrowserRef} style={{ height: '100%' }}>
              {showMyFiles && (
                <div style={{ marginBottom: '16px' }}>
                  {currentPrivatePath && (
                    <Button 
                      size="small" 
                      onClick={() => {
                        setCurrentPrivatePath('');
                      }}
                      style={{ marginBottom: '8px' }}
                    >
                      ← Back to Home
                    </Button>
                  )}
                  <div style={{ 
                    padding: '12px', 
                    background: '#f5f5f5', 
                    borderRadius: '8px',
                    marginBottom: '16px'
                  }}>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '18px' }}>📁 My Files</h3>
                    {/* Path display hidden per user request
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px' }}>
                      <span style={{ color: '#666' }}>Path:</span>
                      <code style={{ background: '#fff', padding: '4px 8px', borderRadius: '4px', flex: 1 }}>
                        {identityId}/{currentPrivatePath}
                      </code>
                    </div>
                    */}
                    {currentPrivatePath && (
                      <Button 
                        size="small" 
                        onClick={() => {
                          const pathParts = currentPrivatePath.split('/').filter(Boolean);
                          pathParts.pop();
                          setCurrentPrivatePath(pathParts.join('/') + (pathParts.length > 0 ? '/' : ''));
                        }}
                        style={{ marginTop: '8px' }}
                      >
                        ↑ Up One Level
                      </Button>
                    )}
                  </div>

                  {loading ? (
                    <div style={{ padding: '40px', textAlign: 'center' }}>
                      <p>Loading files...</p>
                    </div>
                  ) : privateFiles.length === 0 ? (
                    <div style={{ padding: '40px', textAlign: 'center', background: '#f9f9f9', borderRadius: '8px' }}>
                      <p style={{ margin: 0, color: '#666' }}>No files or folders found</p>
                      <p style={{ margin: '8px 0 0 0', fontSize: '14px', color: '#999' }}>
                        Upload files to see them here
                      </p>
                    </div>
                  ) : (
                    <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #ddd' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ background: '#f5f5f5', borderBottom: '2px solid #ddd' }}>
                            <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Name</th>
                            <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Type</th>
                            <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Size</th>
                            <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Last Modified</th>
                          </tr>
                        </thead>
                        <tbody>
                          {privateFiles.map((item: {path: string; isFolder?: boolean; size?: number | null; lastModified?: number | null; eTag?: string}, index: number) => {
                            const fileName = item.path.split('/').filter(Boolean).pop() || item.path;
                            const isFolder = item.isFolder || item.path.endsWith('/');
                            
                            return (
                              <tr 
                                key={index} 
                                style={{ 
                                  borderBottom: '1px solid #eee',
                                  cursor: isFolder ? 'pointer' : 'default',
                                  transition: 'background 0.2s'
                                }}
                                onMouseEnter={(e) => {
                                  if (isFolder) e.currentTarget.style.background = '#f9f9f9';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.background = '';
                                }}
                                onClick={() => {
                                  if (isFolder) {
                                    // Extract the relative path from the full path
                                    const basePath = `${identityId}/`;
                                    const relativePath = (item.path as string).replace(basePath, '');
                                    setCurrentPrivatePath(relativePath.endsWith('/') ? relativePath : relativePath + '/');
                                  }
                                }}
                              >
                                <td style={{ padding: '12px' }}>
                                  {isFolder ? (
                                    <span style={{ color: '#0066cc', fontWeight: 500 }}>
                                      📁 {fileName}
                                    </span>
                                  ) : (
                                    <a 
                                      href="#" 
                                      onClick={async (e: React.MouseEvent<HTMLAnchorElement>) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        try {
                                          const url = await getUrl({ path: item.path });
                                          window.open(url.url.toString(), '_blank');
                                        } catch (error) {
                                          console.error('Error getting file URL:', error);
                                        }
                                      }}
                                      style={{ color: '#0066cc', textDecoration: 'none' }}
                                    >
                                      📄 {fileName}
                                    </a>
                                  )}
                                </td>
                                <td style={{ padding: '12px', color: '#666' }}>
                                  {isFolder ? 'Folder' : 'File'}
                                </td>
                                <td style={{ padding: '12px', color: '#666' }}>
                                  {isFolder ? '-' : item.size ? `${((item.size as number) / 1024).toFixed(2)} KB` : '-'}
                                </td>
                                <td style={{ padding: '12px', color: '#666' }}>
                                  {item.lastModified ? new Date(item.lastModified).toLocaleString() : '-'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
              {currentFolder && !showMyFiles && (
                <div style={{ 
                  padding: '10px', 
                  background: '#e3f2fd', 
                  borderRadius: '4px', 
                  marginBottom: '10px',
                  fontFamily: 'monospace',
                  fontSize: '14px',
                  border: '1px solid #2196f3'
                }}>
                  📂 <strong>Current folder:</strong> {currentFolder || '/'}
                </div>
              )}
              {(() => { console.log('🎨 Rendering StorageBrowser component...'); return null; })()}
              {!showMyFiles && <StorageBrowser />}
              {(() => { console.log('✅ StorageBrowser component rendered'); return null; })()}
            </div>
          )}
          {activeTab === 'admin' && isAdmin && <AdminPanel />}
          {activeTab === 'emailAgent' && (
            <div style={{ padding: '20px' }}>
              <h2>Email Agent Log (beta)</h2>
              <p style={{ color: '#666', marginBottom: '20px' }}>View logs from the LLM agent running on AWS Bedrock</p>
              <Button 
                onClick={async () => {
                  setLoadingLogs(true);
                  try {
                    // TODO: Replace with actual Bedrock API call
                    // For now, using mock data
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    const mockLogs = [
                      { timestamp: new Date().toISOString(), level: 'INFO', message: 'Agent initialized', agentId: 'agent-001' },
                      { timestamp: new Date().toISOString(), level: 'INFO', message: 'Processing summary request', agentId: 'agent-001' },
                      { timestamp: new Date().toISOString(), level: 'SUCCESS', message: 'Email sent successfully', agentId: 'agent-001' },
                    ];
                    setAgentLogs(mockLogs);
                  } catch (error) {
                    console.error('Error fetching logs:', error);
                  } finally {
                    setLoadingLogs(false);
                  }
                }}
                disabled={loadingLogs}
              >
                {loadingLogs ? 'Loading...' : 'Fetch Logs'}
              </Button>
              <div style={{ marginTop: '20px' }}>
                {agentLogs.length > 0 ? (
                  <div style={{ 
                    background: '#1e1e1e', 
                    color: '#d4d4d4', 
                    padding: '15px', 
                    borderRadius: '8px',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    maxHeight: '500px',
                    overflowY: 'auto'
                  }}>
                    {agentLogs.map((log, index) => (
                      <div key={index} style={{ marginBottom: '10px', borderBottom: '1px solid #333', paddingBottom: '10px' }}>
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                          <span style={{ color: '#569cd6' }}>[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                          <span style={{ 
                            color: log.level === 'ERROR' ? '#f48771' : log.level === 'SUCCESS' ? '#4ec9b0' : '#dcdcaa',
                            fontWeight: 'bold'
                          }}>
                            {log.level}
                          </span>
                          <span style={{ color: '#9cdcfe' }}>Agent: {log.agentId}</span>
                        </div>
                        <div style={{ marginTop: '5px', paddingLeft: '10px' }}>
                          {log.message}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: '#666', fontStyle: 'italic' }}>
                    No logs available. Click "Fetch Logs" to retrieve agent logs.
                  </div>
                )}
              </div>
            </div>
          )}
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
