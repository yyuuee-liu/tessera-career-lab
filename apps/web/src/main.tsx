import { createRoot } from 'react-dom/client';
import { injectStyles } from '@a2ui/react/styles';
import { injectBasicCatalogStyles } from '@a2ui/web_core/v0_9/basic_catalog';
import App from './App';
import './styles.css';

// Official renderer styles + Basic Catalog design tokens.
injectStyles();
injectBasicCatalogStyles();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(<App />);
