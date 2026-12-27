'use client';

import React, { useState } from 'react';
import styles from './page.module.css';

export default function ApiReference() {
  const [activeTab, setActiveTab] = useState<'curl' | 'node' | 'python' | 'php'>('curl');

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>API Reference</h1>
        <p className={styles.subtitle}>
          Integrate with our Storage Upload API to seamlessly upload and manage your media files programmatically.
        </p>
      </header>

      <main className={styles.card}>
        <div className={styles.endpoint}>
          <span className={styles.method}>POST</span>
          <span className={styles.url}>https://storage.lootops.me/upload</span>
        </div>

        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', lineHeight: '1.6' }}>
          Uploads a new file to the storage server. This endpoint expects a <code style={{color: '#fff', background: '#000', padding: '2px 6px', borderRadius: '4px'}}>multipart/form-data</code> request.
        </p>

        <h2 className={styles.sectionTitle}>Headers</h2>
        <div className={styles.scroller}><table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>x-api-key</code></td>
              <td><span className={`${styles.badge} ${styles.badgeRequired}`}>Required</span></td>
              <td>Your API key (e.g. <code>YOUR_UPLOAD_KEY</code>).</td>
            </tr>
          </tbody>
        </table></div>

        <h2 className={styles.sectionTitle}>Form Data Parameters</h2>
        <div className={styles.scroller}><table className={styles.table}>
          <thead>
            <tr>
              <th>Parameter</th>
              <th>Type</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>file</code></td>
              <td><span className={`${styles.badge} ${styles.badgeRequired}`}>File</span></td>
              <td>The file you want to upload.</td>
            </tr>
            <tr>
              <td><code>folder</code></td>
              <td><span className={styles.badge}>String</span></td>
              <td>The destination folder (e.g., <code>api_uploads</code>). Defaults to root if omitted.</td>
            </tr>
            <tr>
              <td><code>public</code></td>
              <td><span className={styles.badge}>String</span></td>
              <td>Set to <code>'true'</code> or <code>'false'</code>. Determines if the file is publicly accessible.</td>
            </tr>
          </tbody>
        </table></div>

        <h2 className={styles.sectionTitle}>Example Requests</h2>
        <div className={styles.exampleTabs}>
          <button 
            className={`${styles.tab} ${activeTab === 'curl' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('curl')}
          >
            cURL
          </button>
          <button 
            className={`${styles.tab} ${activeTab === 'node' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('node')}
          >
            Node.js
          </button>
          <button 
            className={`${styles.tab} ${activeTab === 'python' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('python')}
          >
            Python
          </button>
          <button 
            className={`${styles.tab} ${activeTab === 'php' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('php')}
          >
            PHP
          </button>
        </div>

        {activeTab === 'curl' && (
          <pre className={styles.codeBlock}>
            <code>
<span className={styles.keyword}>curl</span> <span className={styles.string}>-X POST</span> \
  https://storage.lootops.me/upload \
  <span className={styles.string}>-H</span> <span className={styles.string}>"x-api-key: YOUR_UPLOAD_KEY"</span> \
  <span className={styles.string}>-F</span> <span className={styles.string}>"file=@/path/to/your/image.jpg"</span> \
  <span className={styles.string}>-F</span> <span className={styles.string}>"folder=api_uploads"</span> \
  <span className={styles.string}>-F</span> <span className={styles.string}>"public=true"</span>
            </code>
          </pre>
        )}

        {activeTab === 'node' && (
          <pre className={styles.codeBlock}>
            <code>
<span className={styles.keyword}>const</span> fs = <span className={styles.keyword}>require</span>(<span className={styles.string}>'fs'</span>);
<span className={styles.keyword}>const</span> FormData = <span className={styles.keyword}>require</span>(<span className={styles.string}>'form-data'</span>);
<span className={styles.keyword}>const</span> fetch = <span className={styles.keyword}>require</span>(<span className={styles.string}>'node-fetch'</span>);

<span className={styles.keyword}>const</span> form = <span className={styles.keyword}>new</span> FormData();
form.<span className={styles.property}>append</span>(<span className={styles.string}>'file'</span>, fs.<span className={styles.property}>createReadStream</span>(<span className={styles.string}>'image.jpg'</span>));
form.<span className={styles.property}>append</span>(<span className={styles.string}>'folder'</span>, <span className={styles.string}>'api_uploads'</span>);
form.<span className={styles.property}>append</span>(<span className={styles.string}>'public'</span>, <span className={styles.string}>'true'</span>);

<span className={styles.property}>fetch</span>(<span className={styles.string}>'https://storage.lootops.me/upload'</span>, {'{'}
  <span className={styles.property}>method</span>: <span className={styles.string}>'POST'</span>,
  <span className={styles.property}>headers</span>: {'{'}
    <span className={styles.string}>'x-api-key'</span>: <span className={styles.string}>'YOUR_UPLOAD_KEY'</span>,
    ...form.<span className={styles.property}>getHeaders</span>()
  {'}'},
  <span className={styles.property}>body</span>: form
{'}'})
.<span className={styles.property}>then</span>(res =&gt; res.<span className={styles.property}>json</span>())
.<span className={styles.property}>then</span>(json =&gt; console.<span className={styles.property}>log</span>(json));
            </code>
          </pre>
        )}

        {activeTab === 'python' && (
          <pre className={styles.codeBlock}>
            <code>
<span className={styles.keyword}>import</span> requests

url = <span className={styles.string}>"https://storage.lootops.me/upload"</span>
headers = {'{'} <span className={styles.string}>"x-api-key"</span>: <span className={styles.string}>"YOUR_UPLOAD_KEY"</span> {'}'}

files = {'{'}
    <span className={styles.string}>'file'</span>: (<span className={styles.string}>'image.jpg'</span>, <span className={styles.property}>open</span>(<span className={styles.string}>'image.jpg'</span>, <span className={styles.string}>'rb'</span>)),
{'}'}
data = {'{'}
    <span className={styles.string}>'folder'</span>: <span className={styles.string}>'api_uploads'</span>,
    <span className={styles.string}>'public'</span>: <span className={styles.string}>'true'</span>
{'}'}

response = requests.<span className={styles.property}>post</span>(url, <span className={styles.property}>headers</span>=headers, <span className={styles.property}>files</span>=files, <span className={styles.property}>data</span>=data)
<span className={styles.keyword}>print</span>(response.<span className={styles.property}>json</span>())
            </code>
          </pre>
        )}

        {activeTab === 'php' && (
          <pre className={styles.codeBlock}>
            <code>
&lt;?php
<span className={styles.keyword}>$url</span> = <span className={styles.string}>"https://storage.lootops.me/upload"</span>;
<span className={styles.keyword}>$cfile</span> = <span className={styles.keyword}>new</span> CURLFile(<span className={styles.string}>'image.jpg'</span>);

<span className={styles.keyword}>$data</span> = <span className={styles.keyword}>array</span>(
    <span className={styles.string}>'file'</span> =&gt; <span className={styles.keyword}>$cfile</span>,
    <span className={styles.string}>'folder'</span> =&gt; <span className={styles.string}>'api_uploads'</span>,
    <span className={styles.string}>'public'</span> =&gt; <span className={styles.string}>'true'</span>
);

<span className={styles.keyword}>$ch</span> = curl_init();
curl_setopt(<span className={styles.keyword}>$ch</span>, CURLOPT_URL, <span className={styles.keyword}>$url</span>);
curl_setopt(<span className={styles.keyword}>$ch</span>, CURLOPT_POST, <span className={styles.keyword}>true</span>);
curl_setopt(<span className={styles.keyword}>$ch</span>, CURLOPT_POSTFIELDS, <span className={styles.keyword}>$data</span>);
curl_setopt(<span className={styles.keyword}>$ch</span>, CURLOPT_HTTPHEADER, <span className={styles.keyword}>array</span>(
    <span className={styles.string}>"x-api-key: YOUR_UPLOAD_KEY"</span>
));
curl_setopt(<span className={styles.keyword}>$ch</span>, CURLOPT_RETURNTRANSFER, <span className={styles.keyword}>true</span>);

<span className={styles.keyword}>$response</span> = curl_exec(<span className={styles.keyword}>$ch</span>);
curl_close(<span className={styles.keyword}>$ch</span>);

<span className={styles.keyword}>echo</span> <span className={styles.keyword}>$response</span>;
?&gt;
            </code>
          </pre>
        )}

        <h2 className={styles.sectionTitle}>Response Example</h2>
        <pre className={styles.codeBlock}>
          <code>
{'{'}
  <span className={styles.property}>"success"</span>: <span className={styles.keyword}>true</span>,
  <span className={styles.property}>"url"</span>: <span className={styles.string}>"/uploads/api_uploads/image_1625.jpg"</span>,
  <span className={styles.property}>"id"</span>: <span className={styles.string}>"12345"</span>
{'}'}
          </code>
        </pre>
      </main>
    </div>
  );
}
