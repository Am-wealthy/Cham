import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, Plugin} from 'vite';

// Math function to convert modern OKLCH colors to standard sRGB (rgb/rgba)
// Compatible with all older browsers (iOS 12-15 Safari, older Android Chrome, WebViews)
function oklchToRgb(lStr: string, cStr: string, hStr: string, aStr?: string): string {
  let l = parseFloat(lStr);
  if (lStr.includes('%')) l = l / 100;
  const c = parseFloat(cStr) || 0;
  const h = parseFloat(hStr) || 0;
  let a = 1;
  if (aStr) {
    a = parseFloat(aStr);
    if (aStr.includes('%')) a = a / 100;
  }
  const hRad = h * (Math.PI / 180);
  const aLab = c * Math.cos(hRad);
  const bLab = c * Math.sin(hRad);
  const l_ = l + 0.3963377774 * aLab + 0.2158037573 * bLab;
  const m_ = l - 0.1055613458 * aLab - 0.0638541728 * bLab;
  const s_ = l - 0.0894841775 * aLab - 1.2914855480 * bLab;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;
  const rLin = +4.0767434036 * L - 3.3077115913 * M + 0.2309699292 * S;
  const gLin = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S;
  const bLin = -0.0041960863 * L - 0.7034186147 * M + 1.7076147010 * S;
  const gamma = (x: number) => {
    const val = Math.max(0, Math.min(1, x));
    return val <= 0.0031308 ? 12.92 * val : 1.055 * Math.pow(val, 1 / 2.4) - 0.055;
  };
  const r = Math.round(gamma(rLin) * 255);
  const g = Math.round(gamma(gLin) * 255);
  const bl = Math.round(gamma(bLin) * 255);
  return a < 1 ? `rgba(${r}, ${g}, ${bl}, ${Math.round(a * 100) / 100})` : `rgb(${r}, ${g}, ${bl})`;
}

// Transforms bleeding-edge CSS into 100% backwards-compatible CSS
function transformCssForLegacyBrowsers(css: string): string {
  // 1. Strip standalone layer statements: e.g. "@layer properties;" or "@layer theme, base, utilities;"
  let result = css.replace(/@layer\s+[^;{]+;/g, '');

  // 2. Unwrap "@layer <name> { ... }" blocks so rules sit directly at top level
  let safety = 0;
  while (safety < 300) {
    safety++;
    const match = result.match(/@layer\s+[^{]*\{/);
    if (!match || match.index === undefined) break;
    const startIndex = match.index;
    const braceStart = startIndex + match[0].length - 1;
    let depth = 1;
    let i = braceStart + 1;
    while (i < result.length && depth > 0) {
      if (result[i] === '{') depth++;
      else if (result[i] === '}') depth--;
      i++;
    }
    if (depth === 0) {
      const innerContent = result.substring(braceStart + 1, i - 1);
      result = result.substring(0, startIndex) + innerContent + result.substring(i);
    } else {
      break;
    }
  }

  // 3. Convert all oklch(...) expressions to standard rgb/rgba
  result = result.replace(
    /oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)/g,
    (match, l, c, h, a) => {
      try {
        return oklchToRgb(l, c, h, a);
      } catch {
        return match;
      }
    }
  );

  // 4. Strip unparseable @property blocks which crash older CSS parsers
  result = result.replace(/@property\s+--[^{]+\{[^}]*\}/g, '');

  return result;
}

function legacyCssCompatPlugin(): Plugin {
  return {
    name: 'legacy-css-compat',
    enforce: 'post',
    transform(code, id) {
      if (id.includes('.css')) {
        return {
          code: transformCssForLegacyBrowsers(code),
          map: null,
        };
      }
    },
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css') && typeof file.source === 'string') {
          file.source = transformCssForLegacyBrowsers(file.source);
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), legacyCssCompatPlugin()],
    envPrefix: ['VITE_', 'BACKEND_', 'RENDER_', 'API_'],
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(
        process.env.VITE_API_URL ||
        process.env.VITE_BACKEND_URL ||
        process.env.BACKEND_URL ||
        process.env.API_URL ||
        process.env.RENDER_EXTERNAL_URL ||
        ""
      ),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: ['es2015', 'chrome64', 'safari12', 'firefox62', 'edge79'],
      cssTarget: ['chrome61', 'safari12', 'firefox60', 'edge79'],
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('jspdf') || id.includes('html2canvas')) {
              return 'vendor-pdf';
            }
            if (id.includes('firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react') || id.includes('motion')) {
              return 'vendor-ui';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
