import { resolve } from 'node:path';
import express, { type RequestHandler } from 'express';

/** Serves the built web app. Unknown paths get index.html, because the browser does the routing. */
export function webApp(folder: string): RequestHandler {
  const root = resolve(folder);
  const files = express.static(root, {
    setHeaders: (res, file) => {
      const hashed = file.startsWith(resolve(root, 'assets'));
      res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  return (req, res, next) => {
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    if (!isRead || /^\/api(\/|$)/.test(req.path)) return next();
    files(req, res, (error?: unknown) => {
      // A missing asset must be a 404: index.html in its place would fail as a script.
      if (error || req.path.startsWith('/assets/')) return next(error);
      res.sendFile('index.html', { root, headers: { 'Cache-Control': 'no-cache' } }, (failure) => failure && next(failure));
    });
  };
}
