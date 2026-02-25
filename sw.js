// 束海峰健康日记 - Service Worker
// 支持离线使用、缓存资源

const CACHE_NAME = 'health-diary-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@300;400;500;700;900&family=JetBrains+Mono:wght@400;600&display=swap'
];

// 安装：预缓存核心资源
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('[SW] 预缓存核心资源');
      // 只缓存本地资源，字体允许失败
      return cache.addAll(['/', '/index.html', '/manifest.json']).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

// 激活：清理旧缓存
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// 请求拦截：离线优先策略
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Anthropic API 请求：直接走网络，不缓存
  if (url.hostname === 'api.anthropic.com') {
    event.respondWith(fetch(event.request));
    return;
  }

  // 字体/CDN 资源：网络优先，失败走缓存
  if (url.hostname.includes('googleapis') || url.hostname.includes('gstatic')) {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 本地资源：缓存优先，失败走网络
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(res => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return res;
      }).catch(() => {
        // 完全离线时返回主页
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

// 后台同步（可选：数据备份）
self.addEventListener('sync', event => {
  if (event.tag === 'sync-health-data') {
    console.log('[SW] 后台同步健康数据');
  }
});

// 推送通知（预留：每周日提醒生成周报）
self.addEventListener('push', event => {
  const data = event.data?.json() || {};
  event.waitUntil(
    self.registration.showNotification(data.title || '健康提醒', {
      body: data.body || '本周数据已记录，点击生成AI周报',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'health-weekly',
      data: { url: '/?tab=report' }
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data?.url || '/')
  );
});
