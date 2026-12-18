'use client';

import { useParams } from 'next/navigation';
import Script from 'next/script';

export default function Analytics() {
  const { accessKey } = useParams();
  // The tracker reports window.location.href, including any key in the path.
  if (accessKey) return null;

  return (
    <Script
      src="https://server.subhanh.com/analytics/script.js?projectId=ca112d5c-9d3c-402e-a130-1b6c631d339c"
      strategy="afterInteractive"
      defer
    />
  );
}
