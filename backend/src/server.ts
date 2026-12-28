import { createApp } from './app';

const PORT = Number(process.env.PORT) || 8080;

createApp().listen(PORT, () => {
  console.log(`Family tree running at http://localhost:${PORT}`);
});
