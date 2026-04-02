
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Camera, RefreshCw, Activity, Info, AlertCircle, 
  Settings2, Sparkles, History, X, SlidersHorizontal,
  Smile, Frown, Meh, AlertTriangle, WifiOff, Key,
  Glasses, GraduationCap, User, Clock, Search,
  Zap, Heart, Ghost, Angry, Eye, EyeOff, BarChart3,
  Save, Download, FileJson, TrendingUp
} from 'lucide-react';
import { GoogleGenAI, Type } from "@google/genai";

// Types
interface Landmark {
  x: number;
  y: number;
}

interface FaceBox {
  id: string; // Unique ID for tracking
  x: number;
  y: number;
  width: number;
  height: number;
  emotion: string;
  emotionIntensity: number; 
  confidence: number; // 0-100
  age?: string;
  accessories?: { name: string; confidence: number }[];
  landmarks?: {
    leftEye: Landmark;
    rightEye: Landmark;
    nose: Landmark;
    mouthLeft: Landmark;
    mouthRight: Landmark;
  };
}

interface DetectionResult {
  faces: number;
  faceBoxes: FaceBox[];
  emotions: string[];
  estimatedAges: string[];
  accessories: string[];
  summary: string;
  timestamp: number;
}

// Helper for dynamic emotion bar gradients
const getEmotionGradient = (emotion: string) => {
  const e = emotion.toLowerCase();
  if (e.includes('happy') || e.includes('joy')) return 'from-cyan-400 to-blue-600';
  if (e.includes('angry') || e.includes('furious')) return 'from-orange-500 to-red-600';
  if (e.includes('sad')) return 'from-slate-500 to-indigo-800';
  if (e.includes('surprised')) return 'from-yellow-300 to-orange-400';
  if (e.includes('fear')) return 'from-purple-500 to-slate-900';
  return 'from-blue-400 to-blue-700';
};

const EmotionIcon = ({ emotion, className }: { emotion: string, className?: string }) => {
  const e = emotion.toLowerCase();
  if (e.includes('happy') || e.includes('joy') || e.includes('smile')) return <Smile className={className} />;
  if (e.includes('sad')) return <Frown className={className} />;
  if (e.includes('angry') || e.includes('furious')) return <Angry className={className} />;
  if (e.includes('surprised') || e.includes('shocked')) return <Zap className={className} />;
  if (e.includes('fear')) return <Ghost className={className} />;
  if (e.includes('love') || e.includes('affection')) return <Heart className={className} />;
  return <Meh className={className} />;
};

const AccessoryIcon = ({ type, className }: { type: string, className?: string }) => {
  const t = type.toLowerCase();
  if (t.includes('glass') || t.includes('spectacle')) return <Glasses className={className} />;
  if (t.includes('hat') || t.includes('cap') || t.includes('helmet')) return <GraduationCap className={className} />;
  return <Search className={className} />;
};

const Header = () => (
  <header className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-950/80 sticky top-0 z-50">
    <div className="flex items-center gap-3">
      <div className="bg-blue-600 p-2 rounded-lg shadow-[0_0_15px_rgba(37,99,235,0.4)]">
        <Activity className="w-6 h-6 text-white" />
      </div>
      <div>
        <h1 className="text-xl font-bold tracking-tight">VISION<span className="text-blue-500 underline decoration-2 underline-offset-4">LAB</span> AI</h1>
        <p className="text-xs text-slate-400 font-medium tracking-wider uppercase">Neural Diagnostics v4.5</p>
      </div>
    </div>
    <div className="flex gap-4">
      <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-slate-900 rounded-full border border-slate-800">
        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
        <span className="text-xs mono text-slate-300 tracking-tighter">ENGINE_STABLE</span>
      </div>
    </div>
  </header>
);

const DetectionOverlay = ({ result, history, privacyMode, selectedHistoryIds }: { 
  result: DetectionResult | null, 
  history: DetectionResult[], 
  privacyMode: boolean,
  selectedHistoryIds: string[]
}) => {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl">
      <div className="scanner-line absolute top-0 w-full z-10 opacity-20" />
      
      {/* Tracking Trails & Glow Filters */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
        <defs>
          <filter id="neonGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>
        
        {/* Connection Trails - Connects boxes with same ID from last capture */}
        {result?.faceBoxes?.map((box) => {
          const prevResult = history[0];
          const prevBox = prevResult?.faceBoxes.find(pb => pb.id === box.id);
          if (prevBox) {
            return (
              <line 
                key={`trail-${box.id}`}
                x1={`${prevBox.x + prevBox.width / 2}%`} 
                y1={`${prevBox.y + prevBox.height / 2}%`} 
                x2={`${box.x + box.width / 2}%`} 
                y2={`${box.y + box.height / 2}%`} 
                stroke="#3b82f6" 
                strokeWidth="4" 
                strokeDasharray="8 4"
                filter="url(#neonGlow)"
                className="opacity-60"
              />
            );
          }
          return null;
        })}

        {/* Landmarks with Tooltips */}
        {result?.faceBoxes?.map((box, bIdx) => {
          if (!box.landmarks || privacyMode) return null;
          const { leftEye, rightEye, nose, mouthLeft, mouthRight } = box.landmarks;
          const points = [
            { name: 'Left Eye', p: leftEye, color: '#3b82f6', size: 3.5 },
            { name: 'Right Eye', p: rightEye, color: '#3b82f6', size: 3.5 },
            { name: 'Nose Root', p: nose, color: '#10b981', size: 4.5 },
            { name: 'Mouth Edge (L)', p: mouthLeft, color: '#f43f5e', size: 3 },
            { name: 'Mouth Edge (R)', p: mouthRight, color: '#f43f5e', size: 3 }
          ];
          return (
            <g key={`land-group-${bIdx}`}>
              {points.map((item, pIdx) => (
                <g key={pIdx} className="group/landmark pointer-events-auto cursor-crosshair">
                  <circle 
                    cx={`${item.p.x}%`} 
                    cy={`${item.p.y}%`} 
                    r={item.size} 
                    fill={item.color}
                    className="stroke-slate-900 stroke-2 hover:scale-150 transition-all duration-200"
                    filter="url(#neonGlow)"
                  />
                  {/* Landmark Label */}
                  <text 
                    x={`${item.p.x + 1}%`} 
                    y={`${item.p.y}%`} 
                    className="text-[8px] mono font-bold fill-blue-400/80 pointer-events-none"
                    style={{ textShadow: '0 0 4px rgba(0,0,0,0.8)' }}
                  >
                    {item.name}
                  </text>
                  <foreignObject 
                    x={`${item.p.x}%`} 
                    y={`${item.p.y + 2}%`} 
                    width="140" 
                    height="60" 
                    className="opacity-0 group-hover/landmark:opacity-100 transition-opacity z-[100] pointer-events-none"
                  >
                    <div className="bg-slate-950/95 border border-blue-500/50 rounded-lg p-2 shadow-2xl backdrop-blur-sm -translate-x-1/2">
                      <p className="text-[10px] font-black text-blue-400 uppercase tracking-tighter mb-0.5">{item.name}</p>
                      <p className="text-[9px] mono text-slate-400 font-medium">COORD: {item.p.x.toFixed(1)}, {item.p.y.toFixed(1)}</p>
                    </div>
                  </foreignObject>
                </g>
              ))}
            </g>
          );
        })}
      </svg>

      {/* Bounding Boxes */}
      {result?.faceBoxes?.map((box, idx) => {
        const isSelected = selectedHistoryIds.includes(box.id);
        return (
          <div 
            key={idx}
            className={`absolute border-2 transition-all duration-300 
              ${isSelected ? 'border-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.6)] animate-pulse' : 'border-blue-500/40'}
              ${privacyMode ? 'backdrop-blur-[80px] bg-slate-950/40 border-slate-700/50' : ''}`}
            style={{
              left: `${box.x}%`,
              top: `${box.y}%`,
              width: `${box.width}%`,
              height: `${box.height}%`
            }}
          >
          {!privacyMode && (
            <>
              {/* Box ID Label */}
              <div className="absolute -top-2 -left-2 bg-blue-600 text-[9px] mono font-black px-2 py-0.5 rounded shadow-[0_4px_10px_rgba(37,99,235,0.4)] text-white">
                OBJ_{box.id.substring(0, 5).toUpperCase()}
              </div>

              {/* Top: Emotion Intensity Meter */}
              <div className="absolute -top-16 left-0 w-[150px] flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-[10px] mono text-blue-300 px-1 font-black">
                  <span className="flex items-center gap-1.5 uppercase">
                    <EmotionIcon emotion={box.emotion} className="w-4 h-4" />
                    {box.emotion}
                  </span>
                  <span>{box.emotionIntensity}%</span>
                </div>
                <div className="h-2.5 w-full bg-slate-950/90 rounded-full border border-white/10 overflow-hidden p-[2px]">
                  <div 
                    className={`h-full rounded-full transition-all duration-1000 bg-gradient-to-r shadow-[0_0_12px_rgba(59,130,246,0.5)] ${getEmotionGradient(box.emotion)}`}
                    style={{ width: `${box.emotionIntensity}%` }}
                  />
                </div>
              </div>

              {/* Confidence Readout */}
              <div className="absolute top-2 right-2 bg-slate-900/90 border border-blue-500/30 px-2 py-1 rounded text-[9px] mono text-blue-400 font-bold">
                CONF: {box.confidence}%
              </div>

              {/* Age Display */}
              <div className="absolute -bottom-9 left-0 bg-slate-950/95 border border-blue-500/30 px-3 py-1.5 rounded-xl text-[10px] mono text-blue-400 flex items-center gap-2 shadow-2xl">
                <Clock className="w-4 h-4" /> {box.age}
              </div>

              {/* Side Accessory Icons with Confidence Labels */}
              <div className="absolute top-0 -right-14 flex flex-col gap-2.5">
                {box.accessories?.map((acc, aIdx) => (
                  <div key={aIdx} className="group/acc relative bg-slate-900/95 border border-blue-500/40 p-2.5 rounded-2xl shadow-2xl flex flex-col items-center gap-1 min-w-[42px] animate-in zoom-in-50">
                    <AccessoryIcon type={acc.name} className="w-5 h-5 text-blue-400" />
                    <span className="text-[8px] mono font-black text-blue-500/80">{acc.confidence}%</span>
                    
                    <div className="absolute left-full ml-4 top-0 opacity-0 group-hover/acc:opacity-100 bg-slate-950 border border-blue-500/40 p-3 rounded-xl text-[10px] mono whitespace-nowrap z-[110] shadow-2xl transition-all scale-95 group-hover/acc:scale-100">
                      <p className="text-blue-400 font-black mb-1">{acc.name.toUpperCase()}</p>
                      <div className="h-1 w-24 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500" style={{ width: `${acc.confidence}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Bracket Details */}
          <div className="absolute -top-1.5 -left-1.5 w-4 h-4 border-t-2 border-l-2 border-blue-400/60" />
          <div className="absolute -top-1.5 -right-1.5 w-4 h-4 border-t-2 border-r-2 border-blue-400/60" />
          <div className="absolute -bottom-1.5 -left-1.5 w-4 h-4 border-b-2 border-l-2 border-blue-400/60" />
          <div className="absolute -bottom-1.5 -right-1.5 w-4 h-4 border-b-2 border-r-2 border-blue-400/60" />
        </div>
        );
      })}
    </div>
  );
};

export default function App() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{msg: string, type: string} | null>(null);
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [history, setHistory] = useState<DetectionResult[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [emotionFilter, setEmotionFilter] = useState<string | null>(null);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<string[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(120);
  const [zoom, setZoom] = useState(1);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const filteredHistory = useMemo(() => {
    let filtered = history;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(h => 
        h.summary.toLowerCase().includes(term) || 
        h.emotions.some(e => e.toLowerCase().includes(term)) ||
        h.accessories.some(a => a.toLowerCase().includes(term))
      );
    }
    if (emotionFilter) {
      filtered = filtered.filter(h => h.emotions.some(e => e.toLowerCase() === emotionFilter.toLowerCase()));
    }
    return filtered;
  }, [history, searchTerm, emotionFilter]);

  const allEmotions = useMemo(() => {
    const emotions = new Set<string>();
    history.forEach(h => h.emotions.forEach(e => emotions.add(e)));
    return Array.from(emotions);
  }, [history]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } 
      });
      setStream(mediaStream);
      if (videoRef.current) videoRef.current.srcObject = mediaStream;
    } catch (err) {
      setError({ msg: "Optical sensor error. Check camera hardware.", type: 'perm' });
    }
  };

  const saveToHistory = () => {
    if (!result) return;
    // Deep copy result to ensure IDs and objects are preserved in history
    const historyItem = JSON.parse(JSON.stringify(result));
    setHistory(prev => [historyItem, ...prev].slice(0, 50));
    setIsSaved(true);
  };

  const exportArchive = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(history, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `visionlab_dump_${Date.now()}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  useEffect(() => {
    startCamera();
    return () => stream?.getTracks().forEach(t => t.stop());
  }, []);

  const captureAndAnalyze = async () => {
    if (!videoRef.current || !canvasRef.current || !process.env.API_KEY) return;
    setLoading(true);
    setIsSaved(false);
    setSelectedHistoryIds([]); // Clear selection on new scan

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const base64Image = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [{
          parts: [
            { text: "Detailed face analysis. Return coordinates (0-100), emotion, emotion intensity (0-100), confidence scores (0-100) for each face and metadata, age range, and accessory confidence list. Include landmarks (eyes, nose, mouth edges). Format strictly as JSON. Each face MUST have a unique persistent 'id' string." },
            { inlineData: { mimeType: 'image/jpeg', data: base64Image } }
          ]
        }],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              faces: { type: Type.NUMBER },
              faceBoxes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    emotion: { type: Type.STRING },
                    emotionIntensity: { type: Type.NUMBER },
                    confidence: { type: Type.NUMBER },
                    age: { type: Type.STRING },
                    accessories: { 
                      type: Type.ARRAY, 
                      items: { 
                        type: Type.OBJECT, 
                        properties: { name: { type: Type.STRING }, confidence: { type: Type.NUMBER } } 
                      } 
                    },
                    landmarks: { 
                      type: Type.OBJECT, 
                      properties: { 
                        leftEye: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } }, 
                        rightEye: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } }, 
                        nose: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } }, 
                        mouthLeft: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } }, 
                        mouthRight: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } } 
                      } 
                    }
                  },
                  required: ["id", "x", "y", "width", "height", "emotion", "emotionIntensity", "confidence", "age", "accessories"]
                }
              },
              emotions: { type: Type.ARRAY, items: { type: Type.STRING } },
              estimatedAges: { type: Type.ARRAY, items: { type: Type.STRING } },
              accessories: { type: Type.ARRAY, items: { type: Type.STRING } },
              summary: { type: Type.STRING }
            },
            required: ["faces", "faceBoxes", "emotions", "estimatedAges", "accessories", "summary"]
          }
        }
      });

      const parsed: DetectionResult = JSON.parse(response.text);
      parsed.timestamp = Date.now();
      setResult(parsed);
    } catch (err) {
      setError({ msg: "Signal lost during neural handshake.", type: 'api' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-blue-600/40">
      <Header />
      
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-8 grid lg:grid-cols-[1fr_420px] gap-8">
        <section className="space-y-6">
          <div className="bg-slate-900 rounded-[3rem] border border-slate-800 aspect-video overflow-hidden shadow-2xl relative shadow-blue-950/20 ring-1 ring-slate-800/50">
            <video 
              ref={videoRef} autoPlay playsInline muted 
              style={{ filter: `brightness(${brightness}%) contrast(${contrast}%) ${privacyMode ? 'grayscale(1) blur(4px)' : ''}`, transform: `scale(${zoom})` }}
              className={`w-full h-full object-cover transition-all duration-700 ${!stream ? 'hidden' : ''}`}
            />
            {stream && <DetectionOverlay result={result} history={history} privacyMode={privacyMode} selectedHistoryIds={selectedHistoryIds} />}
            
            {loading && (
              <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-2xl flex flex-col items-center justify-center z-[60]">
                <div className="relative mb-10">
                  <div className="w-24 h-24 border-4 border-blue-500/5 border-t-blue-500 rounded-full animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Sparkles className="w-10 h-10 text-blue-500 animate-pulse" />
                  </div>
                </div>
                <span className="mono text-[11px] text-blue-400 tracking-[0.6em] font-black uppercase">Reconstructing Vector Mesh</span>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div className="bg-slate-900/60 p-8 rounded-[2.5rem] border border-slate-800 space-y-6 shadow-xl">
              <span className="text-[10px] mono text-slate-500 uppercase font-black tracking-[0.2em] block mb-2">Sensor Calibrations</span>
              {[{ label: 'Luminance', val: brightness, set: setBrightness }, { label: 'Gamma', val: contrast, set: setContrast }, { label: 'Zoom', val: zoom, set: setZoom, min: 1, max: 3, step: 0.1 }].map(c => (
                <div key={c.label} className="space-y-3">
                  <div className="flex justify-between text-[10px] mono text-slate-400">
                    <span>{c.label}</span>
                    <span className="text-blue-500 font-bold">{c.val}{c.label === 'Zoom' ? 'x' : '%'}</span>
                  </div>
                  <input type="range" min={c.min || 50} max={c.max || 200} step={c.step || 1} value={c.val} onChange={e => c.set(Number(e.target.value))} className="w-full h-2 bg-slate-800 rounded-full appearance-none cursor-pointer accent-blue-600" />
                </div>
              ))}
            </div>

            <div className="bg-slate-900/60 p-8 rounded-[2.5rem] border border-slate-800 flex flex-col justify-between shadow-xl">
              <div className="flex justify-between items-center">
                <span className="text-[10px] mono text-slate-500 uppercase font-black tracking-[0.2em]">Safety Protocol</span>
                <button 
                  onClick={() => setPrivacyMode(!privacyMode)}
                  className={`flex items-center gap-3 px-5 py-2.5 rounded-full text-[10px] font-black uppercase transition-all ${privacyMode ? 'bg-red-600 shadow-[0_0_25px_rgba(220,38,38,0.4)] text-white' : 'bg-slate-800 text-slate-500 hover:bg-slate-700'}`}
                >
                  {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />} {privacyMode ? 'Privacy Active' : 'Privacy Inactive'}
                </button>
              </div>
              <div className="flex gap-4 mt-8">
                <button 
                  disabled={loading || !stream} onClick={captureAndAnalyze}
                  className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-5 rounded-[1.5rem] font-black text-xs tracking-[0.3em] uppercase transition-all shadow-xl active:scale-95 flex items-center justify-center gap-4"
                >
                  <Zap className="w-6 h-6 fill-current" /> Scan Frame
                </button>
                {result && !isSaved && (
                  <button onClick={saveToHistory} className="bg-emerald-600 hover:bg-emerald-500 py-5 px-7 rounded-[1.5rem] font-black text-xs transition-all animate-in slide-in-from-right-6 shadow-xl active:scale-95">
                    <Save className="w-6 h-6" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <aside className="space-y-6">
          <div className="bg-slate-900/60 backdrop-blur-2xl rounded-[3rem] border border-slate-800 p-10 space-y-10 shadow-2xl relative overflow-hidden h-full">
            <h2 className="text-[11px] font-black tracking-[0.4em] uppercase text-slate-500 flex items-center gap-4">
              <TrendingUp className="w-5 h-5 text-blue-500" /> Neural State
            </h2>
            
            {result ? (
              <div className="space-y-10 animate-in fade-in zoom-in-95 duration-500 relative z-10">
                <div className="bg-slate-950/80 p-7 rounded-[2rem] border border-blue-500/20 shadow-inner group">
                  <label className="text-[10px] mono text-blue-500 uppercase font-black mb-4 block tracking-widest opacity-60">Synthesized Intel</label>
                  <p className="text-sm text-slate-200 italic leading-relaxed font-medium">"{result.summary}"</p>
                </div>

                <div className="grid grid-cols-2 gap-5">
                  <div className="bg-slate-950/50 p-6 rounded-[2rem] border border-slate-800 flex flex-col items-center gap-2 shadow-lg group hover:border-blue-500/30 transition-colors">
                    <span className="text-[9px] mono text-slate-500 uppercase font-black block">Identifiers</span>
                    <span className="text-4xl font-black text-blue-400 tracking-tighter">{result.faces}</span>
                  </div>
                  <div className="bg-slate-950/50 p-6 rounded-[2rem] border border-slate-800 flex flex-col items-center gap-2 shadow-lg group hover:border-blue-500/30 transition-colors">
                    <span className="text-[9px] mono text-slate-500 uppercase font-black block">Est. Bio-Age</span>
                    <span className="text-xl font-bold text-slate-100">{result.estimatedAges[0] || 'N/A'}</span>
                  </div>
                </div>

                <div className="space-y-5">
                  <label className="text-[10px] mono text-slate-500 uppercase font-black block tracking-widest opacity-60">Sentiment Matrix</label>
                  <div className="flex flex-wrap gap-3">
                    {result.faceBoxes.map((fb, i) => (
                      <div key={i} className="flex items-center gap-3 bg-blue-600/10 text-blue-400 px-5 py-3 rounded-2xl text-[10px] font-black border border-blue-500/10 uppercase shadow-xl hover:bg-blue-600/20 transition-all cursor-default">
                        <EmotionIcon emotion={fb.emotion} className="w-5 h-5" />
                        {fb.emotion} 
                        <span className="opacity-40 font-mono">{fb.confidence}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                {result.accessories.length > 0 && (
                  <div className="space-y-5">
                    <label className="text-[10px] mono text-slate-500 uppercase font-black block tracking-widest opacity-60">Associated Assets</label>
                    <div className="flex flex-wrap gap-3">
                      {result.accessories.map((a, i) => (
                        <span key={i} className="flex items-center gap-3 bg-slate-800/80 text-slate-300 px-5 py-3 rounded-2xl text-[10px] font-bold border border-slate-700 uppercase shadow-lg hover:border-slate-500 transition-all">
                          <AccessoryIcon type={a} className="w-5 h-5 text-blue-400" />
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-32 flex flex-col items-center justify-center opacity-20 grayscale transition-all">
                <Settings2 className="w-20 h-20 mb-10 animate-spin-slow text-slate-700" />
                <p className="text-[12px] font-black text-center uppercase leading-loose tracking-[0.5em]">Awaiting Sensor Linkage...</p>
              </div>
            )}
          </div>
          
          <button onClick={() => setShowHistory(true)} className="w-full py-7 bg-slate-900 hover:bg-slate-800 rounded-[2.5rem] border border-slate-800 flex items-center justify-center gap-6 transition-all hover:border-blue-500/30 group shadow-2xl relative overflow-hidden">
            <History className="w-6 h-6 text-blue-400 group-hover:rotate-[-20deg] transition-transform" />
            <span className="text-[12px] font-black uppercase tracking-[0.4em]">Archived Logs</span>
            <span className="bg-slate-950 px-4 py-1 rounded-xl text-[11px] mono text-slate-500 border border-slate-800">{history.length}</span>
          </button>
        </aside>
      </main>

      {/* History Archive Sidebar */}
      {showHistory && (
        <div className="fixed inset-0 z-[100] flex items-center justify-end">
          <div className="absolute inset-0 bg-black/95 backdrop-blur-xl" onClick={() => setShowHistory(false)} />
          <div className="relative w-full max-w-2xl h-full bg-slate-950 border-l border-slate-800 p-16 flex flex-col shadow-2xl animate-in slide-in-from-right duration-500">
            <div className="flex items-center justify-between mb-16">
              <h2 className="text-4xl font-black flex items-center gap-6 italic tracking-tighter">
                <History className="text-blue-500 w-12 h-12" /> DATA_VAULT
              </h2>
              <div className="flex items-center gap-4">
                <button onClick={exportArchive} className="p-4 hover:bg-slate-900 rounded-[1.5rem] text-blue-400 border border-slate-800 transition-all active:scale-90" title="Full System Export">
                  <FileJson className="w-8 h-8" />
                </button>
                <button onClick={() => setShowHistory(false)} className="p-4 hover:bg-slate-900 rounded-[1.5rem] text-slate-500 hover:text-white transition-all"><X className="w-8 h-8" /></button>
              </div>
            </div>

            <div className="relative mb-8">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-700" />
              <input 
                type="text" placeholder="Search decrypted archives..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-[2rem] py-6 pl-16 pr-8 text-lg focus:outline-none focus:border-blue-500/50 transition-all font-medium shadow-inner"
              />
            </div>

            {/* Emotion Filter Chips */}
            <div className="flex flex-wrap gap-3 mb-12">
              <button 
                onClick={() => setEmotionFilter(null)}
                className={`px-4 py-2 rounded-full text-[10px] font-black uppercase transition-all border ${!emotionFilter ? 'bg-blue-600 border-blue-500 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]' : 'bg-slate-900 border-slate-800 text-slate-500 hover:border-slate-700'}`}
              >
                All Emotions
              </button>
              {allEmotions.map(emotion => (
                <button 
                  key={emotion}
                  onClick={() => setEmotionFilter(emotion === emotionFilter ? null : emotion)}
                  className={`px-4 py-2 rounded-full text-[10px] font-black uppercase transition-all border flex items-center gap-2 ${emotion === emotionFilter ? 'bg-blue-600 border-blue-500 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]' : 'bg-slate-900 border-slate-800 text-slate-500 hover:border-slate-700'}`}
                >
                  <EmotionIcon emotion={emotion} className="w-3 h-3" />
                  {emotion}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-10 pr-6 custom-scrollbar">
              {filteredHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-10">
                  <Activity className="w-32 h-32 mb-10" />
                  <p className="mono text-lg uppercase font-black tracking-[0.6em]">VAULT_EMPTY</p>
                </div>
              ) : filteredHistory.map((h, i) => (
                <div 
                  key={i} 
                  className="bg-slate-900/40 p-10 rounded-[2.5rem] border border-slate-800 hover:border-blue-500/40 cursor-pointer transition-all group relative overflow-hidden shadow-xl" 
                  onClick={() => { 
                    // When clicking history, we highlight these face IDs in the current result if they exist
                    setSelectedHistoryIds(h.faceBoxes.map(fb => fb.id));
                    setShowHistory(false); 
                  }}
                >
                  <div className="flex justify-between items-center mb-6">
                    <span className="text-[11px] mono text-slate-500 bg-slate-950 px-4 py-2 rounded-2xl border border-slate-800/50">{new Date(h.timestamp).toLocaleString()}</span>
                    <span className="text-[12px] font-black text-blue-400 uppercase tracking-widest">{h.faces} Identifiers</span>
                  </div>
                  <p className="text-lg text-slate-200 mb-8 line-clamp-2 leading-relaxed italic font-medium">"{h.summary}"</p>
                  <div className="flex flex-wrap gap-4">
                    {h.faceBoxes.map((fb, idx) => (
                      <span key={idx} className="flex items-center gap-3 bg-blue-600/10 text-blue-400 px-4 py-2.5 rounded-2xl text-[11px] font-black uppercase border border-blue-500/10 shadow-sm">
                        <EmotionIcon emotion={fb.emotion} className="w-5 h-5" /> {fb.emotion} <span className="opacity-40">{fb.confidence}%</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {showClearConfirm ? (
              <div className="mt-16 p-8 bg-red-950/30 border border-red-500/30 rounded-[2.5rem] animate-in zoom-in-95">
                <p className="text-center text-red-400 font-black uppercase tracking-widest mb-6">Confirm Permanent Purge?</p>
                <div className="flex gap-4">
                  <button 
                    onClick={() => { setHistory([]); setShowClearConfirm(false); }}
                    className="flex-1 py-4 bg-red-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg hover:bg-red-500 transition-all"
                  >
                    Yes, Purge
                  </button>
                  <button 
                    onClick={() => setShowClearConfirm(false)}
                    className="flex-1 py-4 bg-slate-800 text-slate-300 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-700 transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button 
                onClick={() => setShowClearConfirm(true)} 
                className="mt-16 py-8 bg-red-600/5 text-red-500/50 rounded-[2rem] text-sm font-black mono tracking-[0.5em] border border-red-500/10 hover:bg-red-600/10 hover:text-red-500 transition-all uppercase shadow-2xl"
              >
                Clear Archive
              </button>
            )}
          </div>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 20px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #3b82f6; }
        @keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .animate-spin-slow { animation: spin-slow 30s linear infinite; }
      `}</style>
    </div>
  );
}
