import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, Pause, ChevronRight, ChevronLeft, 
  Sparkles, BookOpen, RotateCcw, Volume2, X, Download, Upload, CheckCircle
} from 'lucide-react';
import { Slide, AppState } from './types';
import { generateSlideContent, generateSlideImage, generateSpeech } from './services/geminiService';
import { SlideView } from './components/SlideView';
import { AudioInput } from './components/AudioInput';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [topicPrompt, setTopicPrompt] = useState('');
  
  // Auto-play / Presentation state
  const [isPresenting, setIsPresenting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Audio Input state
  const [isTranscribing, setIsTranscribing] = useState(false);

  // Initialize Audio Context on user interaction
  const initAudio = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  // --- Core Generators ---

  const handleGenerate = async () => {
    if (!topicPrompt.trim()) return;
    
    setShowPromptModal(false);
    setAppState(AppState.GENERATING_STRUCTURE);
    setSlides([]);
    setCurrentSlideIndex(0);

    try {
      // 1. Structure
      const generatedSlides = await generateSlideContent(topicPrompt);
      setSlides(generatedSlides);
      setAppState(AppState.GENERATING_ASSETS);

      // 2. Images (Parallel Fetch)
      const slidesWithImages = [...generatedSlides];
      const imagePromises = generatedSlides.map(async (slide, index) => {
        try {
          const imageUrl = await generateSlideImage(slide.imagePrompt);
          slidesWithImages[index] = { ...slide, imageUrl };
        } catch (error) {
          console.error(`Failed to generate image for slide ${slide.id}`, error);
          slidesWithImages[index] = { ...slide, imageUrl: `https://picsum.photos/seed/${slide.id}/1920/1080` }; 
        }
      });

      await Promise.all(imagePromises);
      setSlides([...slidesWithImages]);
      setAppState(AppState.READY);

    } catch (error) {
      console.error(error);
      setAppState(AppState.ERROR);
    }
  };

  // --- Import / Export ---
  
  const exportPresentation = () => {
    const dataStr = JSON.stringify(slides, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `lumina-lesson-${Date.now()}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileObj = event.target.files && event.target.files[0];
    if (!fileObj) {
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = e.target?.result;
        if (typeof json === 'string') {
          const parsedSlides = JSON.parse(json) as Slide[];
          if (Array.isArray(parsedSlides) && parsedSlides.length > 0) {
            setSlides(parsedSlides);
            setCurrentSlideIndex(0);
            setAppState(AppState.READY);
          } else {
            alert("Invalid lesson file.");
          }
        }
      } catch (error) {
        console.error("Failed to parse file", error);
        alert("Failed to load lesson file.");
      }
    };
    reader.readAsText(fileObj);
    // Reset input
    event.target.value = ''; 
  };

  // --- Presentation Logic ---

  const stopAudio = () => {
    if (activeSourceRef.current) {
      activeSourceRef.current.stop();
      activeSourceRef.current = null;
    }
    setIsSpeaking(false);
  };

  const nextSlide = useCallback(() => {
    setCurrentSlideIndex(prev => {
        if (prev < slides.length - 1) {
          return prev + 1;
        } else {
          // Finished
          setIsPresenting(false);
          setAppState(AppState.COMPLETED);
          return prev;
        }
    });
  }, [slides.length]);

  const playSlideAudio = useCallback(async (text: string) => {
    initAudio();
    stopAudio();
    setIsSpeaking(true);

    try {
      const audioBuffer = await generateSpeech(text);
      if (!audioContextRef.current) return;

      const buffer = await audioContextRef.current.decodeAudioData(audioBuffer);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContextRef.current.destination);
      
      activeSourceRef.current = source;
      
      source.onended = () => {
        setIsSpeaking(false);
        // Auto-advance logic
        if (isPresenting) {
            setTimeout(() => {
                nextSlide();
            }, 700);
        }
      };

      source.start(0);
    } catch (error) {
      console.error("TTS Playback failed", error);
      setIsSpeaking(false);
      if(isPresenting) {
          setTimeout(nextSlide, 2000); 
      }
    }
  }, [isPresenting, nextSlide]);

  // Effect to trigger audio when slide changes while presenting
  useEffect(() => {
    if (isPresenting && appState === AppState.READY && slides[currentSlideIndex]) {
        const timer = setTimeout(() => {
            playSlideAudio(slides[currentSlideIndex].content);
        }, 500);
        return () => clearTimeout(timer);
    } else if (!isPresenting) {
        stopAudio();
    }
  }, [currentSlideIndex, isPresenting, appState, slides, playSlideAudio]);


  const prevSlide = () => {
    setCurrentSlideIndex(prev => Math.max(0, prev - 1));
    stopAudio();
    setIsPresenting(false); 
  };

  const togglePresentation = () => {
    if (isPresenting) {
        setIsPresenting(false);
        stopAudio();
    } else {
        setIsPresenting(true);
    }
  };


  // --- Render ---

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 overflow-hidden relative selection:bg-indigo-500/30 font-sans">
      
      {/* Hidden File Input */}
      <input 
        type="file" 
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".json"
        className="hidden"
      />

      {/* Header / Nav */}
      <nav className="absolute top-0 left-0 right-0 z-50 p-6 flex justify-between items-center bg-gradient-to-b from-slate-950 to-transparent">
        <div 
          className="flex items-center gap-3 cursor-pointer" 
          onClick={() => setAppState(AppState.IDLE)}
        >
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Sparkles className="text-white w-6 h-6" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-white">Lumina<span className="text-indigo-400">Teach</span></span>
        </div>

        <div className="flex gap-4">
             {appState === AppState.READY && (
                 <button 
                 onClick={togglePresentation}
                 className={`
                    flex items-center gap-2 px-6 py-2.5 rounded-full font-semibold transition-all duration-300 shadow-lg
                    ${isPresenting 
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20' 
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 hover:scale-105 hover:shadow-emerald-500/25'
                    }
                 `}
               >
                 {isPresenting ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
                 {isPresenting ? "Stop Presenting" : "Start Auto-Play"}
               </button>
             )}
            
            {(appState === AppState.READY || appState === AppState.COMPLETED) && (
               <button 
               onClick={exportPresentation}
               className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 text-white rounded-full font-medium hover:bg-slate-700 transition-all border border-slate-700"
               title="Export Lesson"
             >
               <Download className="w-5 h-5" />
             </button>
            )}

            <button 
              onClick={() => setShowPromptModal(true)}
              className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-full font-semibold hover:bg-indigo-500 hover:scale-105 transition-all duration-300 shadow-lg shadow-indigo-500/25"
            >
              <BookOpen className="w-5 h-5" />
              New Lesson
            </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="h-screen w-full relative flex flex-col justify-center items-center">
        
        {appState === AppState.IDLE && (
          <div className="text-center max-w-2xl px-6 animate-fade-in-up">
            <h1 className="text-6xl font-bold mb-6 bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-rose-400 pb-2">
              Future of Learning
            </h1>
            <p className="text-xl text-slate-400 mb-12 leading-relaxed">
              Create immersive, AI-narrated educational presentations in seconds. 
              Visuals, structure, and voice—all generated instantly.
            </p>
            <div className="flex gap-4 justify-center">
              <button 
                onClick={() => setShowPromptModal(true)}
                className="group relative inline-flex items-center justify-center px-8 py-4 font-bold text-white transition-all duration-200 bg-indigo-600 font-lg rounded-full hover:bg-indigo-500 focus:outline-none ring-offset-2 focus:ring-2 ring-indigo-400"
              >
                Start Creating
                <ChevronRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
              
              <button 
                onClick={handleImportClick}
                className="inline-flex items-center justify-center px-8 py-4 font-bold text-slate-300 transition-all duration-200 bg-slate-800 border border-slate-700 font-lg rounded-full hover:bg-slate-700 hover:text-white focus:outline-none ring-offset-2 focus:ring-2 ring-slate-600"
              >
                <Upload className="mr-2 w-5 h-5" />
                Import Code
              </button>
            </div>
          </div>
        )}

        {(appState === AppState.GENERATING_STRUCTURE || appState === AppState.GENERATING_ASSETS) && (
            <div className="flex flex-col items-center gap-6">
                <div className="relative w-24 h-24">
                    <div className="absolute inset-0 rounded-full border-4 border-indigo-500/30"></div>
                    <div className="absolute inset-0 rounded-full border-4 border-t-indigo-500 animate-spin"></div>
                    <Sparkles className="absolute inset-0 m-auto w-8 h-8 text-indigo-400 animate-pulse" />
                </div>
                <div className="text-center">
                    <h3 className="text-2xl font-semibold text-white mb-2">
                        {appState === AppState.GENERATING_STRUCTURE ? "Structuring Lesson..." : "Painting Slides..."}
                    </h3>
                    <p className="text-slate-400">Using Gemini 2.5 & 3 Pro to craft your experience</p>
                </div>
            </div>
        )}

        {appState === AppState.READY && slides.length > 0 && (
            <SlideView 
                slide={slides[currentSlideIndex]} 
                isActive={true} 
            />
        )}

        {appState === AppState.COMPLETED && (
             <div className="relative z-10 max-w-2xl mx-auto text-center p-8 bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-3xl animate-in fade-in zoom-in duration-500">
                <CheckCircle className="w-20 h-20 text-emerald-400 mx-auto mb-6" />
                <h2 className="text-4xl font-bold text-white mb-4">Lesson Complete!</h2>
                <p className="text-xl text-slate-300 mb-8">
                  You've reached the end of the presentation. Would you like to save this lesson for later?
                </p>
                
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                   <button 
                    onClick={exportPresentation}
                    className="flex items-center justify-center gap-2 px-8 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition-all shadow-lg shadow-indigo-500/25"
                   >
                     <Download className="w-5 h-5" />
                     Download Lesson Code
                   </button>
                   
                   <button 
                    onClick={() => {
                        setCurrentSlideIndex(0);
                        setAppState(AppState.READY);
                    }}
                    className="flex items-center justify-center gap-2 px-8 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold transition-all border border-slate-700"
                   >
                     <RotateCcw className="w-5 h-5" />
                     Restart Lesson
                   </button>
                </div>
             </div>
        )}
        
        {appState === AppState.ERROR && (
            <div className="text-center p-8 bg-red-500/10 border border-red-500/20 rounded-2xl max-w-md">
                <div className="text-red-400 text-xl font-bold mb-2">Generation Failed</div>
                <p className="text-red-300/80 mb-6">We encountered an issue connecting to the AI models. Please check your API limits or try again.</p>
                <button 
                    onClick={() => setAppState(AppState.IDLE)}
                    className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded-lg transition-colors"
                >
                    <RotateCcw className="w-4 h-4" /> Try Again
                </button>
            </div>
        )}

      </main>

      {/* Footer Controls (Only when Ready) */}
      {appState === AppState.READY && (
        <div className="absolute bottom-0 left-0 right-0 p-8 flex justify-center items-center gap-8 z-50 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent">
            <button 
                onClick={prevSlide}
                disabled={currentSlideIndex === 0}
                className="p-3 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed backdrop-blur-sm transition-all"
            >
                <ChevronLeft className="w-6 h-6" />
            </button>
            
            <div className="flex gap-2">
                {slides.map((_, idx) => (
                    <div 
                        key={idx} 
                        className={`h-1.5 rounded-full transition-all duration-300 ${idx === currentSlideIndex ? 'w-8 bg-indigo-500' : 'w-2 bg-slate-600'}`}
                    />
                ))}
            </div>

            <button 
                onClick={() => {
                    stopAudio();
                    nextSlide();
                }}
                className="p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm transition-all"
            >
                <ChevronRight className="w-6 h-6" />
            </button>
        </div>
      )}

      {/* Prompt Modal */}
      {showPromptModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl w-full max-w-lg shadow-2xl relative">
                <button 
                    onClick={() => setShowPromptModal(false)}
                    className="absolute top-4 right-4 text-slate-500 hover:text-white transition-colors"
                >
                    <X className="w-6 h-6" />
                </button>

                <h2 className="text-3xl font-bold text-white mb-2">What would you like to learn?</h2>
                <p className="text-slate-400 mb-6">Enter a topic, and we'll generate a comprehensive presentation.</p>

                <div className="space-y-4">
                    <div className="relative">
                        <textarea 
                            value={topicPrompt}
                            onChange={(e) => setTopicPrompt(e.target.value)}
                            placeholder="e.g., The history of the Roman Empire, Introduction to Quantum Physics..."
                            className="w-full h-32 bg-slate-800 border-2 border-slate-700 rounded-xl p-4 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-0 outline-none resize-none transition-all"
                        />
                        <div className="absolute bottom-4 right-4">
                           <AudioInput 
                             isTranscribing={isTranscribing}
                             setIsTranscribing={setIsTranscribing}
                             onTranscriptionComplete={(text) => {
                               setTopicPrompt(prev => (prev ? prev + " " + text : text));
                             }}
                           />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <button 
                            onClick={() => setShowPromptModal(false)}
                            className="px-6 py-3 rounded-xl font-medium text-slate-400 hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={handleGenerate}
                            disabled={!topicPrompt.trim() || isTranscribing}
                            className="px-8 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold shadow-lg shadow-indigo-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-[1.02]"
                        >
                            Generate Lesson
                        </button>
                    </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default App;