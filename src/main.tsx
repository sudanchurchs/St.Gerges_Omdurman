import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

function syncSocialMetadata() {
  if (typeof window === 'undefined' || !window.location?.origin) return;
  try {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const previewImageUrl = new URL('./og-preview.jpg', document.baseURI || window.location.href).href;

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;

    const imageSelectors = [
      'meta[property="og:image"]',
      'meta[property="og:image:secure_url"]',
      'meta[name="twitter:image"]',
      'meta[itemprop="image"]',
    ];
    for (const selector of imageSelectors) {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = previewImageUrl;
    }
  } catch {
    // Keep static relative metadata intact if URL construction is unavailable
  }
}

syncSocialMetadata();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
