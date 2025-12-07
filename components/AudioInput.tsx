import React, { useState, useRef, useCallback } from 'react';
import { Mic, Square, Loader2, Sparkles } from 'lucide-react';
import { transcribeAudio } from '../services/geminiService';

interface AudioInputProps {
  onTranscriptionComplete: (text: string) => void;
  isTranscribing: boolean;
  setIsTranscribing: (v: boolean) => void;
}

export const AudioInput: React.FC<AudioInputProps> = ({ onTranscriptionComplete, isTranscribing, setIsTranscribing }) => {
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      chunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        // Clean up tracks
        stream.getTracks().forEach(track => track.stop());
        
        setIsTranscribing(true);
        try {
          const text = await transcribeAudio(blob);
          onTranscriptionComplete(text);
        } catch (error) {
          console.error("Transcription failed", error);
          alert("Failed to transcribe audio.");
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Microphone access denied or not available.");
    }
  }, [onTranscriptionComplete, setIsTranscribing]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [isRecording]);

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={isRecording ? stopRecording : startRecording}
        disabled={isTranscribing}
        className={`
          flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-all duration-200
          ${isRecording 
            ? 'bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30' 
            : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/20'
          }
          ${isTranscribing ? 'opacity-50 cursor-not-allowed' : ''}
        `}
      >
        {isTranscribing ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : isRecording ? (
          <Square className="w-5 h-5 fill-current" />
        ) : (
          <Mic className="w-5 h-5" />
        )}
        
        <span className="text-sm">
          {isTranscribing ? 'Processing...' : isRecording ? 'Stop & Transcribe' : 'Voice Input'}
        </span>
      </button>
      {isRecording && (
        <span className="flex h-3 w-3 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
        </span>
      )}
    </div>
  );
};
