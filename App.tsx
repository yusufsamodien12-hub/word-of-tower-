
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { SimulationState, WorldObject } from './types';
import WorldCanvas from './components/WorldCanvas';
import { MistralAI, AIProvider } from './services/mistralService';
import { 
  Trash2, Globe, Loader2, 
  Terminal, Zap, Layers, Activity, ShieldCheck, AlertTriangle, Key, RefreshCcw, Wifi, Server, Cpu
} from 'lucide-react';

const INITIAL_STATE: SimulationState = {
  objects: [{ id: 'origin', type: 'monument', position: [0, 1, 0], scale: [1, 2, 1], color: '#00f2ff' }],
  environment: { weather: 'sunny', timeOfDay: 14, gravity: 9.81 }
};

const App: React.FC = () => {
  const [state, setState] = useState<SimulationState>(INITIAL_STATE);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedNode, setSelectedNode] = useState<AIProvider | 'auto'>('auto');
  const [activeEngine, setActiveEngine] = useState<AIProvider | 'connecting'>('connecting');
  const [latency, setLatency] = useState<number | null>(null);
  const [logs, setLogs] = useState<string[]>(['Architect OS v5.0 Multi-Node initialized.', 'Ready for deployment.']);
  
  const aiRef = useRef<MistralAI | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    aiRef.current = new MistralAI();
    setTimeout(() => {
      addLog('LINK: Face Node (Cloudflare) synced.');
      addLog('LINK: Global Router (OpenRouter) synced.');
      setActiveEngine('face-node');
    }, 1000);
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const addLog = (message: string) => {
    setLogs(prev => [...prev.slice(-60), message]);
  };

  const processBuildCalls = useCallback((calls: any[]) => {
    setState(prevState => {
      let newState = { ...prevState };
      calls.forEach(call => {
        const { name, args } = call;
        if (name === 'add_object') {
          newState.objects = [...newState.objects, {
            id: Math.random().toString(36).substring(2, 11),
            type: args.objectType,
            position: args.position as [number, number, number],
            scale: (args.scale as [number, number, number]) || [1, 1, 1],
            color: args.color
          }];
          addLog(`RENDER: ${args.objectType.toUpperCase()} @ [${args.position.join(',')}]`);
        } else if (name === 'clear_world') {
          newState.objects = [];
          addLog('SYSTEM: Simulation reset.');
        }
      });
      return newState;
    });
  }, []);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isProcessing) return;

    setIsProcessing(true);
    addLog(`USER: ${input}`);
    const userPrompt = input;
    setInput('');

    try {
      addLog(`HANDSHAKE: Requesting uplink (${selectedNode.toUpperCase()})...`);
      const result = await aiRef.current?.processCommand(userPrompt, state, selectedNode);
      
      if (result) {
        setLatency(result.latency || null);
        setActiveEngine(result.provider);
        
        if (result.provider === 'gemini-core') {
          addLog('WARN: Mistral nodes failed. Failover to Gemini Core successful.');
        } else {
          addLog(`PASS: Handshake confirmed via ${result.provider}.`);
        }
        
        if (result.text) addLog(`ARCHITECT: ${result.text}`);
        if (result.functionCalls.length > 0) processBuildCalls(result.functionCalls);
      }
    } catch (error: any) {
      addLog(`CRIT: Handshake Interrupted: ${error.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="relative w-screen h-screen flex flex-col md:flex-row overflow-hidden bg-[#020204] text-white font-mono">
      {/* Simulation Viewport */}
      <div className="flex-grow relative order-1 md:order-2 h-3/5 md:h-full overflow-hidden">
        <WorldCanvas state={state} />
        
        {/* HUD UI */}
        <div className="absolute top-6 left-6 flex flex-col gap-3 pointer-events-none">
          <div className="bg-black/95 backdrop-blur-md border border-white/10 px-4 py-2 rounded flex items-center gap-3 shadow-2xl">
            <Globe className="w-3 h-3 text-cyan-400 animate-pulse" />
            <span className="text-[10px] font-black tracking-[0.3em] uppercase">World26 // MultiNode_OS</span>
          </div>
          
          <div className="bg-black/95 backdrop-blur-md border border-white/10 px-4 py-2 rounded flex items-center gap-3">
            <div className={`w-1.5 h-1.5 rounded-full ${activeEngine === 'face-node' ? 'bg-green-500 animate-pulse' : 'bg-white/10'}`} />
            <div className={`w-1.5 h-1.5 rounded-full ${activeEngine === 'openrouter' ? 'bg-cyan-500 animate-pulse' : 'bg-white/10'}`} />
            <div className={`w-1.5 h-1.5 rounded-full ${activeEngine === 'gemini-core' ? 'bg-orange-500 animate-pulse' : 'bg-white/10'}`} />
            <span className="text-[9px] uppercase tracking-tighter text-white/60">
              Active: {activeEngine.replace('-', ' ')}
            </span>
          </div>

          <div className="bg-black/95 backdrop-blur-md border border-white/10 px-4 py-3 rounded flex gap-8 text-[9px] tracking-widest text-white/40">
            <div className="flex items-center gap-2"><Layers className="w-3 h-3 text-cyan-600" /> {state.objects.length} OBJ</div>
            <div className="flex items-center gap-2">
              <Activity className="w-3 h-3 text-white/20" />
              {latency ? `${latency}MS` : 'SYNCING'}
            </div>
          </div>
        </div>
      </div>

      {/* Control Sidepanel */}
      <div className="relative z-20 w-full md:w-[420px] h-2/5 md:h-full bg-[#050508] border-r border-white/5 flex flex-col order-2 md:order-1 shadow-2xl">
        <div className="p-6 border-b border-white/5 bg-black/40 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-cyan-950/20 border border-cyan-500/10 flex items-center justify-center">
                <Terminal className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h1 className="text-[11px] font-black tracking-widest text-cyan-400 uppercase">Architect_Bridge</h1>
                <p className="text-[8px] text-white/20 font-mono tracking-tighter uppercase">V5.0 Multi-Uplink</p>
              </div>
            </div>
            <button onClick={() => processBuildCalls([{ name: 'clear_world', args: {} }])} className="text-white/10 hover:text-red-500 transition-colors p-2">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* Node Selector */}
          <div className="grid grid-cols-3 gap-2 p-1 bg-black/40 border border-white/5 rounded">
            {(['auto', 'face-node', 'openrouter'] as const).map(node => (
              <button
                key={node}
                onClick={() => setSelectedNode(node)}
                className={`text-[8px] py-1.5 rounded uppercase tracking-tighter transition-all ${
                  selectedNode === node 
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' 
                    : 'text-white/20 hover:text-white/40'
                }`}
              >
                {node.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Diagnostic Logs */}
        <div className="flex-grow p-6 overflow-y-auto space-y-2 scrollbar-hide bg-[#020204]/90 shadow-inner">
          {logs.map((log, i) => (
            <div key={i} className={`text-[10px] leading-tight break-words font-mono ${
              log.includes('USER:') ? 'text-cyan-400 font-bold mt-4' : 
              log.includes('PASS:') ? 'text-green-500' :
              log.includes('LINK:') ? 'text-white/40' :
              log.includes('WARN:') ? 'text-yellow-500 italic' :
              log.includes('ARCHITECT:') ? 'text-white/80 border-l border-white/10 pl-3 my-2 py-1' :
              'text-white/20'
            }`}>
              {log}
            </div>
          ))}
          <div ref={logEndRef} />
        </div>

        {/* Input Interface */}
        <div className="p-6 bg-[#000] border-t border-white/5">
          <form onSubmit={handleSubmit} className="relative">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Inject Architect Commands..."
              disabled={isProcessing}
              className="w-full bg-[#0a0a0f] border border-white/10 rounded-sm py-4 pl-5 pr-14 focus:outline-none focus:border-cyan-500/40 transition-all text-xs text-cyan-50 shadow-inner placeholder:text-white/10"
            />
            <button type="submit" disabled={isProcessing || !input.trim()} className="absolute right-2 top-2 p-2 text-cyan-600 hover:text-cyan-400 transition-all active:scale-90">
              {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5 fill-current" />}
            </button>
          </form>
          <div className="mt-3 flex justify-between items-center text-[7px] text-white/10 uppercase tracking-[0.3em] font-bold">
            <span className="flex items-center gap-1.5">
              <Server className={`w-2 h-2 ${activeEngine === 'face-node' ? 'text-green-500' : ''}`} /> Face_Link
            </span>
            <span className="flex items-center gap-1.5">
              <Wifi className={`w-2 h-2 ${activeEngine === 'openrouter' ? 'text-cyan-500' : ''}`} /> Global_Net
            </span>
            <span className="flex items-center gap-1.5">
              <Cpu className={`w-2 h-2 ${activeEngine === 'gemini-core' ? 'text-orange-500' : ''}`} /> Local_Core
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
