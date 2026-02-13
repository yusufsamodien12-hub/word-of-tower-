
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { SimulationState, WorldObject, ObjectiveState } from './types';
import WorldCanvas from './components/WorldCanvas';
import { MistralAI, AIProvider } from './services/mistralService';
import { 
  Trash2, Globe, Loader2, Zap, BrainCircuit, Sparkles, Server, Activity, 
  Target, RotateCcw, CheckCircle2, AlertTriangle, ListChecks, CloudUpload, Database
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
  lessonsLearned: []
};

const App: React.FC = () => {
  const [state, setState] = useState<SimulationState>(INITIAL_STATE);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [objective, setObjective] = useState<ObjectiveState>(INITIAL_OBJECTIVE);
  const [selectedNode, setSelectedNode] = useState<AIProvider | 'auto'>('auto');
  const [activeEngine, setActiveEngine] = useState<AIProvider | 'connecting'>('connecting');
  const [logs, setLogs] = useState<string[]>(['Architect OS v6.5 Online. Checking Cloud Sync...']);
  
  const aiRef = useRef<MistralAI>(new MistralAI());
  const logEndRef = useRef<HTMLDivElement>(null);

  // Load Remote Memory on mount
  useEffect(() => {
    const initMemory = async () => {
      setIsSyncing(true);
      const remoteData = await aiRef.current.loadRemoteMemory();
      if (remoteData.lessons.length > 0) {
        setObjective(prev => ({ ...prev, lessonsLearned: remoteData.lessons }));
        addLog(`REMOTE: Successfully synced ${remoteData.lessons.length} historical lessons from Cloudflare.`);
      } else {
        addLog(`REMOTE: New session initialized. No historical memory found.`);
      }
      setIsSyncing(false);
    };
    initMemory();
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const addLog = (message: string) => setLogs(prev => [...prev.slice(-60), message]);

  const processBuildCalls = useCallback((calls: any[]) => {
    setState(prevState => {
      let newState = { ...prevState };
      let memoryUpdated = false;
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
          setObjective(prev => ({ ...prev, lessonsLearned: [...prev.lessonsLearned, args.lesson] }));
          addLog(`LEARNED FROM ERROR: ${args.lesson}`);
          memoryUpdated = true;
        } else if (name === 'evaluate_objective') {
          if (args.isComplete) {
            setObjective(prev => ({ ...prev, status: 'completed' }));
            addLog(`SUCCESS: Objective reached. ${args.summary}`);
          }
        }
      });
      if (memoryUpdated) {
        setIsSyncing(true);
        setTimeout(() => setIsSyncing(false), 800);
      }
      return newState;
    });
  }, []);

  // Autonomous Objective Loop
  useEffect(() => {
    if (objective.status === 'active' || objective.status === 'refining') {
      const runTrial = async () => {
        if (objective.trialCount >= objective.maxTrials) {
          setObjective(prev => ({ ...prev, status: 'completed' }));
          addLog("SYSTEM: Max trials reached. Finalizing build.");
          return;
        }

        setIsProcessing(true);
        try {
          const prompt = objective.trialCount === 0 
            ? `Start Objective: ${objective.task}` 
            : `Refine Objective: ${objective.task}. Last trial had errors: ${objective.lessonsLearned.slice(-1)}`;
            
          const result = await aiRef.current.processCommand(
            prompt, 
            state, 
            { trial: objective.trialCount + 1, max: objective.maxTrials, task: objective.task },
            selectedNode
          );

          setActiveEngine(result.provider);
          processBuildCalls(result.functionCalls);
          
          setObjective(prev => ({
            ...prev,
            trialCount: prev.trialCount + 1,
            status: prev.status === 'completed' ? 'completed' : 'refining'
          }));

        } catch (e: any) {
          addLog(`CRIT: Loop Error - ${e.message}`);
          setObjective(prev => ({ ...prev, status: 'idle' }));
        } finally {
          setIsProcessing(false);
        }
      };

      const timer = setTimeout(runTrial, 2000);
      return () => clearTimeout(timer);
    }
  }, [objective.status, objective.trialCount]);

  const startObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setObjective({ ...INITIAL_OBJECTIVE, task: input, status: 'active' });
    setInput('');
    addLog(`INITIATING OBJECTIVE: ${input}`);
  };

  return (
    <div className="relative w-screen h-screen flex flex-col md:flex-row bg-[#020204] text-white font-mono overflow-hidden">
      {/* Simulation */}
      <div className="flex-grow relative h-1/2 md:h-full">
        <WorldCanvas state={state} />
        
        {/* HUD */}
        <div className="absolute top-6 left-6 space-y-3 pointer-events-none">
          <div className="bg-black/90 border border-white/10 px-4 py-2 rounded flex items-center gap-3">
            <Globe className="w-3 h-3 text-cyan-400 animate-pulse" />
            <span className="text-[10px] font-black tracking-widest uppercase">World26 // Autonomous_Build</span>
          </div>

          {objective.status !== 'idle' && (
            <div className="bg-cyan-500/10 border border-cyan-500/30 backdrop-blur-md p-4 rounded-sm w-[280px]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[9px] font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-2">
                  <Target className="w-3 h-3" /> Objective Active
                </span>
                <span className="text-[9px] text-cyan-400/60">TRIAL {objective.trialCount}/{objective.maxTrials}</span>
              </div>
              <p className="text-[10px] text-white/80 mb-2 truncate italic">"{objective.task}"</p>
              <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden">
                <div 
                  className="bg-cyan-500 h-full transition-all duration-1000" 
                  style={{ width: `${(objective.trialCount / objective.maxTrials) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sidebar Controls */}
      <div className="w-full md:w-[450px] bg-[#050508] border-l border-white/5 flex flex-col shadow-2xl z-30">
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BrainCircuit className="w-6 h-6 text-cyan-500" />
              <div>
                <h1 className="text-xs font-black uppercase tracking-widest">Mistral Architect</h1>
                <span className="text-[8px] text-white/30 uppercase tracking-tighter">Autonomous Learning Core</span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className={`p-1 rounded-full transition-all duration-500 ${isSyncing ? 'text-cyan-400' : 'text-white/10'}`}>
                <CloudUpload className={`w-4 h-4 ${isSyncing ? 'animate-bounce' : ''}`} />
              </div>
              <button onClick={() => setState(INITIAL_STATE)} className="text-white/10 hover:text-red-500 transition-colors">
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Trial & Error Log */}
          <div className="bg-black/40 border border-white/5 rounded p-4 h-[120px] overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-[8px] font-bold text-white/40 uppercase tracking-widest">
                <ListChecks className="w-3 h-3" /> Lessons from Failure
              </div>
              <div className="flex items-center gap-1.5 text-[7px] text-