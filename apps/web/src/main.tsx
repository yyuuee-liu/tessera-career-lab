import { createRoot } from 'react-dom/client';
import { injectStyles } from '@a2ui/react/styles';
import { injectBasicCatalogStyles } from '@a2ui/web_core/v0_9/basic_catalog';

// Official renderer styles + Basic Catalog design tokens. Product tokens live
// in product/product.css and map the A2UI variables onto the same scale.
injectStyles();
injectBasicCatalogStyles();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

const container = createRoot(root);

if (window.location.pathname.startsWith('/phase0')) {
  void import('./phase0/Phase0App').then(({ default: Phase0App }) => {
    container.render(<Phase0App />);
  });
} else {
  void import('./product/ProductApp').then(({ default: ProductApp }) => {
    container.render(<ProductApp />);
  });
}
