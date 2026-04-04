import { useState, useCallback, useEffect, useRef, Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { PassBuilder } from './components/PassBuilder';
import { PassPreview } from './components/PassPreview';
import { TemplateSelector } from './components/TemplateSelector';
import { Footer } from './components/Footer';
import { BackgroundEffects } from './components/BackgroundEffects';
import { ShareModal } from './components/ShareModal';
import { useLanguage } from './lib/LanguageContext';
import type { PassData, PassTemplate } from './types';
import { Eye, EyeOff } from 'lucide-react';

// Lazy load pages for code splitting
const Docs = lazy(() => import('./pages/Docs').then(m => ({ default: m.Docs })));
const Api = lazy(() => import('./pages/Api').then(m => ({ default: m.Api })));

type Page = 'home' | 'docs' | 'api';

interface ShareInfo {
  downloadUrl: string;
  passTitle: string;
}

interface GeneratePassErrorResponse {
  error?: {
    code?: string;
    message?: string;
  };
}

const defaultPassData: PassData = {
  title: 'My Card',
  subtitle: '',
  description: '',
  backgroundColor: '#1a1a2e',
  foregroundColor: '#ffffff',
  labelColor: '#bbbbbb',
  logoText: '',
  barcodeData: '',
  barcodeFormat: 'PKBarcodeFormatQR',
  passType: 'generic',
  headerFields: [],
  primaryFields: [],
  secondaryFields: [],
  auxiliaryFields: [],
};

export default function App() {
  const { t } = useLanguage();
  const [page, setPage] = useState<Page>('home');
  const [passData, setPassData] = useState<PassData>(defaultPassData);
  const [selectedTemplate, setSelectedTemplate] = useState<PassTemplate | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [shareInfo, setShareInfo] = useState<ShareInfo | null>(null);
  const [showPreviewMobile, setShowPreviewMobile] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const builderRef = useRef<HTMLDivElement>(null);

  // Handle browser navigation
  useEffect(() => {
    const handleRoute = () => {
      const path = window.location.pathname;
      if (path === '/docs') {
        setPage('docs');
      } else if (path === '/api') {
        setPage('api');
      } else {
        setPage('home');
      }
    };

    handleRoute();
    window.addEventListener('popstate', handleRoute);
    return () => window.removeEventListener('popstate', handleRoute);
  }, []);

  const navigate = (newPage: Page) => {
    const path = newPage === 'home' ? '/' : `/${newPage}`;
    window.history.pushState({}, '', path);
    setPage(newPage);
    window.scrollTo(0, 0);
  };

  const handleTemplateSelect = useCallback((template: PassTemplate) => {
    setSelectedTemplate(template);
    setGenerationError(null);
    setPassData(prev => ({
      ...prev,
      passType: template.passType,
      backgroundColor: template.defaultColor,
      title: template.name,
    }));
    setShowBuilder(true);
    setShowPreviewMobile(false);
    // Scroll to top after a brief delay to ensure DOM is ready
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 100);
  }, []);

  const handlePassDataChange = useCallback((updates: Partial<PassData>) => {
    setGenerationError(null);
    setPassData(prev => ({ ...prev, ...updates }));
  }, []);

  const getLocalizedErrorMessage = useCallback((code?: string, fallback?: string) => {
    switch (code) {
      case 'invalid_pass_data':
      case 'invalid_json':
        return t('invalidPassDataError');
      case 'certificate_error':
        return t('certificateError');
      case 'generation_failed':
      case 'internal_error':
        return t('passGenerationFailedError');
      default:
        return fallback || t('passGenerationFailedError');
    }
  }, [t]);

  const handleGenerate = useCallback(async () => {
    if (!passData.barcodeData) {
      setGenerationError(t('barcodeRequiredError'));
      return;
    }

    setGenerationError(null);
    setIsGenerating(true);
    try {
      // Request JSON response to get share URL
      const response = await fetch('/api/pass/generate', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(passData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null) as GeneratePassErrorResponse | null;
        throw new Error(getLocalizedErrorMessage(errorData?.error?.code, errorData?.error?.message));
      }

      const data = await response.json();
      
      // Show share modal with QR code
      setShareInfo({
        downloadUrl: data.downloadUrl,
        passTitle: passData.title || 'Pass',
      });
    } catch (error) {
      console.error('Error generating pass:', error);
      setGenerationError(error instanceof Error ? error.message : t('passGenerationFailedError'));
    } finally {
      setIsGenerating(false);
    }
  }, [getLocalizedErrorMessage, passData, t]);

  const handleDirectDownload = useCallback(async () => {
    if (!shareInfo) return;

    // Fetch the pass directly
    const response = await fetch(shareInfo.downloadUrl);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shareInfo.passTitle}.pkpass`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setShareInfo(null);
  }, [shareInfo]);

  const handleReset = useCallback(() => {
    setGenerationError(null);
    setPassData(defaultPassData);
    setSelectedTemplate(null);
    setShowBuilder(false);
  }, []);

  const handleHomeClick = () => {
    handleReset();
    navigate('home');
  };

  return (
    <div className="min-h-screen relative noise">
      <BackgroundEffects />
      
      <div className="relative z-10">
        <Header 
          onReset={handleHomeClick} 
          showReset={showBuilder || page !== 'home'} 
          currentPage={page}
          onNavigate={navigate}
        />
        
        <main className="container mx-auto px-4 py-8">
          <AnimatePresence mode="wait">
            {page === 'docs' ? (
              <motion.div
                key="docs"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Suspense fallback={<PageLoader />}>
                  <Docs />
                </Suspense>
              </motion.div>
            ) : page === 'api' ? (
              <motion.div
                key="api"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Suspense fallback={<PageLoader />}>
                  <Api />
                </Suspense>
              </motion.div>
            ) : !showBuilder ? (
              <motion.div
                key="landing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.3 }}
              >
                <Hero />
                <TemplateSelector 
                  onSelect={handleTemplateSelect} 
                  selectedTemplate={selectedTemplate}
                />
              </motion.div>
            ) : (
              <motion.div
                key="builder"
                ref={builderRef}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="grid lg:grid-cols-2 gap-8 items-start"
              >
                <div>
                  <PassBuilder 
                    passData={passData}
                    onChange={handlePassDataChange}
                    onGenerate={handleGenerate}
                    isGenerating={isGenerating}
                    errorMessage={generationError}
                  />
                  
                  {/* Mobile Preview Toggle */}
                  <button
                    onClick={() => setShowPreviewMobile(!showPreviewMobile)}
                    className="lg:hidden w-full mt-4 py-3 rounded-xl glass flex items-center justify-center gap-2 text-white/70 hover:text-white transition-colors"
                  >
                    {showPreviewMobile ? (
                      <>
                        <EyeOff className="w-4 h-4" />
                        <span>{t('hidePreview')}</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        <span>{t('showPreview')}</span>
                      </>
                    )}
                  </button>
                </div>
                
                {/* Desktop: always show, Mobile: toggle */}
                <div className={`lg:sticky lg:top-24 ${showPreviewMobile ? 'block' : 'hidden lg:block'}`}>
                  <PassPreview passData={passData} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
        
        <Footer onNavigate={navigate} />
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={!!shareInfo}
        onClose={() => setShareInfo(null)}
        downloadUrl={shareInfo?.downloadUrl || ''}
        passTitle={shareInfo?.passTitle || ''}
        onDirectDownload={handleDirectDownload}
      />
    </div>
  );
}

// Loading component for lazy-loaded pages
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
