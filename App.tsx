
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { SimulationState, WorldObject, ObjectiveState } from './types';
import WorldCanvas from './components/WorldCanvas';
import { WorldAI } from './services/geminiService';
import { MemoryProxy } from './services/storageService';
import { LiveArchitect } from './services/liveService';
import { 
  Trash2, Globe, Loader2, Zap, BrainCircuit, Sparkles, Server, Activity, 
  Target, RotateCcw, CheckCircle2, AlertTriangle, ListChecks, Database, 
  HardDrive, ShieldCheck, Mic, MicOff, Infinity, Square, Clock
} from 'lucide-react';

const INITIAL_STATE: SimulationState = {
  objects: [{ id: 'origin', type: 'monument', position: [0, 1, 0], scale: [1, 2, 1], color: '#00f2ff' }],
  environment: { weather: 'sunny', timeOfDay: 14, gravity: 9.81 }
};

const INITIAL_OBJECTIVE: ObjectiveState = {
  task: '',
  status: 'idle',
  trialCount: 0,
  maxTrials: 5,
  lessonsLearned: [],
  isContinuous: false
};

const App: React.FC = () => {
  const [state, setState] = useState<SimulationState>(INITIAL_STATE);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isLoopMode, setIsLoopMode] = useState(false);
  const [storageStatus, setStorageStatus] = useState<'idle' | 'syncing' | 'ready' | 'offline'>('idle');
  const [lastSave, setLastSave] = useState<string | null>(null);
  const [objective, setObjective] = useState<ObjectiveState>(INITIAL_OBJECTIVE);
  const [activeEngine, setActiveEngine] = useState<string>('GEMINI 3 PRO');
  const [logs, setLogs] = useState<string[]>(['System Boot. Initializing World Core...']);
  
  const aiRef = useRef<WorldAI>(new WorldAI());
  const storageRef = useRef<MemoryProxy>(new MemoryProxy());
  const liveRef = useRef<LiveArchitect>(new LiveArchitect());
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadMemory = async () => {
      setStorageStatus('syncing');
      const data = await storageRef.current.load();
      if (data.lessons.length > 0) {
        setObjective(prev => ({ ...prev, lessonsLearned: data.lessons }));
        addLog(`STORAGE: Retrieved ${data.lessons.length} lessons from Neural Proxy.`);
        setStorageStatus('ready');
      } else {
        setStorageStatus('ready');
        addLog('STORAGE: Neural session initialized (Fresh Buffer).');
      }
    };
    loadMemory();
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const addLog = (message: string) => setLogs(prev => [...prev.slice(-60), message]);

  const processBuildCalls = useCallback(async (calls: any[]) => {
    let memoryUpdated = false;
    let newLessons: string[] = [];

    setState(prevState => {
      let newState = { ...prevState };
      calls.forEach(call => {
        const { name, args } = call;
        if (name === 'add_object') {
          newState.objects = [...newState.objects, {
            id: Math.random().toString(36).substring(2, 11),
            type: args.objectType,
            position: args.position,
            scale: args.scale || [1, 1, 1],
            color: args.color
          }];
        } else if (name === 'record_lesson') {
          newLessons.push(args.lesson);
          memoryUpdated = true;
          addLog(`LEARNED: ${args.lesson}`);
        } else if (name === 'evaluate_objective') {
          // In loop mode, evaluate_objective doesn't stop the engine, 
          // but we still log the AI's "thought" that it has finished a phase.
          if (args.isComplete && !objective.isContinuous) {
            setObjective(prev => ({ ...prev, status: 'completed' }));
            addLog(`SUCCESS: ${args.summary}`);
          } else if (args.isComplete && objective.isContinuous) {
            addLog(`LOOP STATUS: Cycle optimization complete - ${args.summary}`);
          }
        } else if (name === 'update_environment') {
           newState.environment = {
             ...newState.environment,
             ...(args.weather && { weather: args.weather }),
             ...(args.timeOfDay !== undefined && { timeOfDay: args.timeOfDay })
           };
        } else if (name === 'clear_world') {
           newState.objects = [];
        }
      });
      return newState;
    });

    if (memoryUpdated) {
      setObjective(prev => {
        const updatedLessons = [...prev.lessonsLearned, ...newLessons];
        setStorageStatus('syncing');
        storageRef.current.save({ knowledge: [], lessons: updatedLessons }).then(ok => {
          setStorageStatus(ok ? 'ready' : 'offline');
          if (ok) setLastSave(new Date().toLocaleTimeString());
        });
        return { ...prev, lessonsLearned: updatedLessons };
      });
    }
  }, [objective.isContinuous]);

  const toggleVoiceMode = async () => {
    if (isVoiceActive) {
      liveRef.current.stop();
      setIsVoiceActive(false);
      addLog('VOICE: Neural link disconnected.');
    } else {
      try {
        setIsProcessing(true);
        addLog('VOICE: Establishing Live Neural Link...');
        await liveRef.current.connect(
          (name, args) => processBuildCalls([{ name, args }]),
          (text) => addLog(`VOICE_TRANSCRIPT: ${text}`)
        );
        setIsVoiceActive(true);
        addLog('VOICE: Link established. Architects standing by.');
      } catch (e: any) {
        addLog(`ERR: Voice link failed. ${e.message}`);
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const stopObjective = () => {
    setObjective(prev => ({ ...prev, status: 'completed' }));
    addLog('OBJECTIVE: Autonomous refinement stopped by operator.');
  };

  useEffect(() => {
    if (objective.status === 'active' || objective.status === 'refining') {
      const runTrial = async () => {
        // Only stop if NOT in continuous mode and limit reached
        if (!objective.isContinuous && objective.trialCount >= objective.maxTrials) {
          setObjective(prev => ({ ...prev, status: 'completed' }));
          return;
        }

        setIsProcessing(true);
        try {
          const result = await aiRef.current.processCommand(
            objective.trialCount === 0 ? objective.task : `Refinement Phase ${objective.trialCount + 1}: ${objective.task}`,
            state,
            { lessons: objective.lessonsLearned, knowledge: [] },
            { trial: objective.trialCount + 1, max: objective.maxTrials, task: objective.task }
          );

          await processBuildCalls(result.functionCalls);
          if (result.text) addLog(`AI: ${result.text}`);
          
          setObjective(prev => ({
            ...prev,
            trialCount: prev.trialCount + 1,
            status: prev.status === 'completed' ? 'completed' : 'refining'
          }));

        } catch (e: any) {
          addLog(`ERR: ${e.message}`);
          setObjective(prev => ({ ...prev, status: 'idle' }));
        } finally {
          setIsProcessing(false);
        }
      };

      const timer = setTimeout(runTrial, 2500); // Slower interval for better observation
      return () => clearTimeout(timer);
    }
  }, [objective.status, objective.trialCount, state, objective.task, objective.maxTrials, objective.lessonsLearned, objective.isContinuous, processBuildCalls]);

  const startObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setObjective({ 
      ...INITIAL_OBJECTIVE, 
      task: input, 
      status: 'active', 
      isContinuous: isLoopMode 
    });
    setInput('');
    addLog(`OBJECTIVE: ${input} [${isLoopMode ? 'CONTINUOUS LOOP' : 'AUTO PHASE'}]`);
  };

  return (
    <div className="relative w-screen h-screen flex flex-col md:flex-row bg-[#020204] text-white font-mono overflow-hidden">
      {/* 3D Viewport */}
      <div className="flex-grow relative h-1/2 md:h-full">
        <WorldCanvas state={state} />
        
        <div className="absolute top-6 left-6 space-y-3 pointer-events-none">
          <div className="bg-black/90 border border-white/10 px-4 py-2 rounded flex items-center gap-3">
            <Globe className="w-3 h-3 text-cyan-400 animate-pulse" />
            <span className="text-[10px] font-black tracking-widest uppercase">World26 // Neural_Sim</span>
          </div>

          {(objective.status === 'active' || objective.status === 'refining') && (
            <div className="bg-cyan-950/40 border border-cyan-500/30 backdrop-blur-xl p-4 rounded w-[280px] shadow-2xl pointer-events-auto">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[9px] font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-2">
                  <Target className="w-3 h-3" /> Construction Phase
                </span>
                <span className="text-[9px] text-cyan-400/60 flex items-center gap-1">
                  {objective.isContinuous ? <Infinity className="w-3 h-3" /> : `TRIAL ${objective.trialCount}/${objective.maxTrials}`}
                </span>
              </div>
              <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden mb-3">
                <div 
                  className={`h-full transition-all duration-700 ${objective.isContinuous ? 'bg-purple-500 w-full animate-pulse' : 'bg-cyan-500'}`} 
                  style={{ width: objective.isContinuous ? '100%' : `${(objective.trialCount / objective.maxTrials) * 100}%` }}
                />
              </div>
              <button 
                onClick={stopObjective}
                className="w-full bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-500 text-[8px] py-1.5 rounded uppercase font-black transition-colors flex items-center justify-center gap-2"
              >
                <Square className="w-2.5 h-2.5 fill-current" /> Terminate Link
              </button>
            </div>
          )}
        </div>

        {isVoiceActive && (
          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-black/80 border border-cyan-500/50 px-6 py-3 rounded-full backdrop-blur-md flex items-center gap-4 animate-bounce">
            <div className="flex gap-1">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className={`w-1 h-3 bg-cyan-400 rounded-full animate-pulse`} style={{ animationDelay: `${i * 0.1}s` }} />
              ))}
            </div>
            <span className="text-[10px] font-bold tracking-widest text-cyan-400 uppercase">Voice Uplink Active</span>
          </div>
        )}
      </div>

      {/* Control Interface */}
      <div className="w-full md:w-[450px] bg-[#050508] border-l border-white/5 flex flex-col z-30 shadow-2xl">
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center rounded">
                <BrainCircuit className="w-5 h-5 text-cyan-500" />
              </div>
              <div>
                <h1 className="text-xs font-black uppercase tracking-tighter">Gemini Architect</h1>
                <span className="text-[8px] text-white/30 tracking-widest uppercase">{activeEngine} Reasoning</span>
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={toggleVoiceMode}
                title="Voice Architecture"
                className={`p-2 rounded transition-all ${isVoiceActive ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'text-white/20 hover:text-white/50 border border-transparent'}`}
              >
                {isVoiceActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
              <button 
                onClick={() => setState(INITIAL_STATE)} 
                title="Wipe World Data"
                className="text-white/10 hover:text-red-400 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-black/40 border border-white/5 rounded p-4 h-[140px] overflow-y-auto custom-scrollbar relative">
            <div className="flex items-center justify-between mb-3 sticky top-0 bg-[#050508] pb-2 z-10">
              <div className="flex items-center gap-2 text-[8px] font-bold text-white/40 uppercase tracking-widest">
                <ListChecks className="w-3 h-3" /> Historical Trials
              </div>
              <div className="flex items-center gap-1.5 text-[7px] text-green-500/50">
                <ShieldCheck className="w-2.5 h-2.5" /> NEURAL SYNC ACTIVE
              </div>
            </div>
            {objective.lessonsLearned.length === 0 ? (
              <p className="text-[8px] text-white/10 italic">Awaiting storage buffer initialization...</p>
            ) : (
              <div className="space-y-2">
                {objective.lessonsLearned.map((lesson, i) => (
                  <div key={i} className="text-[9px] text-orange-400/70 flex items-start gap-2 border-l border-orange-400/20 pl-2">
                    <span className="opacity-40">T{i+1}:</span> <span>{lesson}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={startObjective} className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3 h-3 text-cyan-400" />
                <span className="text-[8px] font-bold text-white/30 uppercase tracking-widest">New Directive</span>
              </div>
              <button 
                type="button"
                onClick={() => setIsLoopMode(!isLoopMode)}
                className={`flex items-center gap-2 px-2 py-1 rounded border transition-all ${isLoopMode ? 'border-purple-500/50 text-purple-400 bg-purple-500/10' : 'border-white/5 text-white/20'}`}
              >
                <Infinity className={`w-3 h-3 ${isLoopMode ? 'animate-pulse' : ''}`} />
                <span className="text-[7px] font-black uppercase tracking-widest">Loop Mode</span>
              </button>
            </div>
            <div className="relative group">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={isVoiceActive ? "Listening for voice..." : "Deploy autonomous task..."}
                className="w-full bg-black border border-white/10 rounded py-3 px-4 text-xs focus:border-cyan-500/40 outline-none transition-all placeholder:text-white/5 pr-12"
                disabled={objective.status !== 'idle' && objective.status !== 'completed'}
              />
              <button 
                type="submit" 
                className="absolute right-2 bottom-1.5 p-1.5 text-cyan-700 hover:text-cyan-400 disabled:opacity-0"
                disabled={!input.trim() || (objective.status !== 'idle' && objective.status !== 'completed')}
              >
                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin text-cyan-400" /> : <Zap className="w-4 h-4 fill-current" />}
              </button>
            </div>
          </form>
        </div>

        <div className="flex-grow bg-[#020204]/50 border-y border-white/5 p-6 overflow-y-auto space-y-2 scrollbar-hide">
          {logs.map((log, i) => (
            <div key={i} className={`text-[10px] font-mono leading-relaxed border-b border-white/5 pb-1 ${
              log.includes('SUCCESS') ? 'text-green-500' :
              log.includes('STORAGE') ? 'text-cyan-500 font-bold' :
              log.includes('ERR') ? 'text-red-500 font-bold' :
              log.includes('VOICE') ? 'text-purple-400' :
              log.includes('LOOP') ? 'text-indigo-400 font-bold' :
              'text-white/20'
            }`}>
              <span className="opacity-30 mr-2">[{new Date().toLocaleTimeString()}]</span> {log}
            </div>
          ))}
          <div ref={logEndRef} />
        </div>

        <div className="p-4 bg-black flex justify-between items-center border-t border-white/5">
          <div className="flex flex-col gap-1">
            <div className="flex gap-4 items-center">
              <Database className="w-3 h-3 text-white/20" />
              <span className="text-[8px] text-white/40 uppercase tracking-widest font-black">
                ID: {storageRef.current.getSessionId().substring(0, 8)}
              </span>
            </div>
            {lastSave && (
              <div className="flex items-center gap-1.5 text-[7px] text-green-500/40 font-bold uppercase">
                <Clock className="w-2 h-2" /> Sync {lastSave}
              </div>
            )}
          </div>
          <div className="text-[8px] flex items-center gap-3 font-bold">
            <div className={`flex items-center gap-1.5 px-2 py-1 rounded border transition-all ${
              storageStatus === 'ready' ? 'border-green-500/20 text-green-500 bg-green-500/5' : 
              storageStatus === 'syncing' ? 'border-cyan-500/20 text-cyan-500 bg-cyan-500/5' :
              storageStatus === 'offline' ? 'border-red-500/20 text-red-500 bg-red-500/5' :
              'border-white/5 text-white/20'
            }`}>
              <Activity className={`w-2.5 h-2.5 ${storageStatus === 'syncing' ? 'animate-pulse' : ''}`} /> 
              {storageStatus.toUpperCase()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
