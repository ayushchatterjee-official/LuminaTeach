import React from 'react';
import { Slide } from '../types';
import { motion, AnimatePresence } from 'framer-motion';

interface SlideViewProps {
  slide: Slide;
  isActive: boolean;
}

export const SlideView: React.FC<SlideViewProps> = ({ slide, isActive }) => {
  if (!isActive) return null;

  return (
    <AnimatePresence>
      <motion.div
        key={slide.id}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 1 }} // Slower crossfade for smoothness
        className="absolute inset-0 w-full h-full flex flex-col justify-end p-12 overflow-hidden"
      >
        {/* Background Image */}
        {slide.imageUrl ? (
           <motion.div 
             initial={{ scale: 1.1 }}
             animate={{ scale: 1 }}
             transition={{ duration: 15, repeat: Infinity, repeatType: "reverse" }}
             className="absolute inset-0 -z-10"
           >
             <img 
               src={slide.imageUrl} 
               alt={slide.imagePrompt} 
               className="w-full h-full object-cover opacity-60"
             />
             <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/60 to-transparent" />
           </motion.div>
        ) : (
          <div className="absolute inset-0 bg-slate-800 -z-10 animate-pulse" />
        )}

        {/* Text Content */}
        <div className="relative z-10 max-w-4xl mx-auto text-center mb-12">
          <motion.h1 
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.8 }}
            className="text-5xl md:text-7xl font-bold slide-font text-white mb-8 drop-shadow-lg"
          >
            {slide.title}
          </motion.h1>
          
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 1, duration: 0.8 }}
            className="bg-black/40 backdrop-blur-md p-6 rounded-xl border border-white/10 shadow-2xl inline-block"
          >
            <p className="text-xl md:text-2xl text-slate-100 leading-relaxed max-w-2xl">
              {slide.content}
            </p>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};