const CACHE = "pages";
const PAGE = "./index.html";
const NETWORK_TIMEOUT = 4000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Первую загрузку страницы worker ещё не перехватывает, поэтому сохраняет её сам
      const cache = await caches.open(CACHE);
      try {
        await cache.add(new Request(PAGE, { cache: "reload" }));
      } catch {
        // Без сети страница сохранится при следующем удачном открытии
      }
      await self.clients.claim();
    })(),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Превышено время ожидания сети")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function fetchPage(url) {
  // Штатный запрос браузер взял бы из HTTP-кэша, а нужна всегда свежая версия
  const response = await fetch(new Request(url, { cache: "reload" }));
  if (!response.ok || response.type !== "basic") {
    throw new Error(`Страница не получена: ${response.status}`);
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const fresh = fetchPage(event.request.url);
      try {
        const response = await withTimeout(fresh, NETWORK_TIMEOUT);
        await cache.put(PAGE, response.clone());
        return response;
      } catch (error) {
        // Сеть медленная или её нет: показываем сохранённую версию, а ответ сети, если придёт, запасаем
        fresh.then((response) => cache.put(PAGE, response)).catch(() => undefined);
        const saved = await cache.match(PAGE);
        if (!saved) throw error;
        return saved;
      }
    })(),
  );
});
