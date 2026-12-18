import { getLang } from './i18n.js';
import { createRoot } from 'react-dom/client';
import '@fonts';
import './styles.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);

document.documentElement.lang = getLang();
