/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState, useCallback} from 'react';
import {FilesetResolver, HandLandmarker, DrawingUtils} from '@mediapipe/tasks-vision';
import {motion, AnimatePresence} from 'motion/react';

type Gesture = 'Rock' | 'Paper' | 'Scissors';
type GameState = 'Idle' | 'Countdown' | 'Detecting' | 'Result';

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [handLandmarker, setHandLandmarker] = useState<HandLandmarker | null>(null);
  const [gameState, setGameState] = useState<GameState>('Idle');
  const [countdown, setCountdown] = useState(3);
  const [userGesture, setUserGesture] = useState<Gesture | null>(null);
  const [pcGesture, setPcGesture] = useState<Gesture | null>(null);
  const [result, setResult] = useState<'Win' | 'Lose' | 'Draw' | null>(null);
  const [score, setScore] = useState({player: 0, pc: 0, streak: 0});

  useEffect(() => {
    async function initMediaPipe() {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
      );
      const landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
          delegate: "GPU"
        },
        runningMode: "VIDEO",
        numHands: 1
      });
      setHandLandmarker(landmarker);
    }
    initMediaPipe();
  }, []);

  useEffect(() => {
    if (!videoRef.current) return;
    navigator.mediaDevices.getUserMedia({video: true}).then(stream => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(e => console.error("Video play interrupted:", e));
      }
    });
  }, []);

  const classifyGesture = useCallback((landmarks: any[]) => {
    const wrist = landmarks[0];
    const getDistance = (p1: any, p2: any) => Math.sqrt((p1.x - p2.x)**2 + (p1.y - p2.y)**2);
    
    const tips = [8, 12, 16, 20]; 
    const pips = [6, 10, 14, 18]; 
    
    const isExtended = tips.map((tipIdx, i) => {
      const tip = landmarks[tipIdx];
      const pip = landmarks[pips[i]];
      return getDistance(wrist, tip) > getDistance(wrist, pip);
    });

    const [isIndexExtended, isMiddleExtended, isRingExtended, isPinkyExtended] = isExtended;

    if (!isIndexExtended && !isMiddleExtended && !isRingExtended && !isPinkyExtended) return 'Rock';
    if (isIndexExtended && isMiddleExtended && !isRingExtended && !isPinkyExtended) return 'Scissors';
    if (isIndexExtended && isMiddleExtended && isRingExtended && isPinkyExtended) return 'Paper';
    return null;
  }, []);

  useEffect(() => {
    if (!handLandmarker || !videoRef.current || !canvasRef.current) return;

    const canvasCtx = canvasRef.current.getContext('2d');
    const drawingUtils = new DrawingUtils(canvasCtx!);

    let animationFrameId: number;
    const detect = () => {
      if (videoRef.current && videoRef.current.readyState === 4) {
        const results = handLandmarker.detectForVideo(videoRef.current, performance.now());
        
        canvasCtx!.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height);
        
        let gesture: Gesture | null = null;
        if (results.landmarks.length > 0) {
          const landmarks = results.landmarks[0];
          drawingUtils.drawConnectors(landmarks, HandLandmarker.HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 5});
          drawingUtils.drawLandmarks(landmarks, {color: '#FF0000', lineWidth: 2});
          gesture = classifyGesture(landmarks);
        }

        if (gameState === 'Detecting' && gesture) {
          setUserGesture(gesture);
          const pcChoices: Gesture[] = ['Rock', 'Paper', 'Scissors'];
          const pc = pcChoices[Math.floor(Math.random() * 3)];
          setPcGesture(pc);
          
          if (gesture === pc) {
            setResult('Draw');
            setScore(s => ({...s, streak: 0}));
          }
          else if (
            (gesture === 'Rock' && pc === 'Scissors') ||
            (gesture === 'Paper' && pc === 'Rock') ||
            (gesture === 'Scissors' && pc === 'Paper')
          ) {
            setResult('Win');
            setScore(s => ({...s, player: s.player + 1, streak: s.streak + 1}));
          } else {
            setResult('Lose');
            setScore(s => ({...s, pc: s.pc + 1, streak: 0}));
          }
          setGameState('Result');
          return;
        }
      }
      animationFrameId = requestAnimationFrame(detect);
    };
    detect();
    return () => cancelAnimationFrame(animationFrameId);
  }, [gameState, handLandmarker, classifyGesture]);

  const startGame = () => {
    setGameState('Countdown');
    setCountdown(3);
    const timer = setInterval(() => {
      setCountdown(c => {
        if (c === 1) {
          clearInterval(timer);
          setGameState('Detecting');
          return 3;
        }
        return c - 1;
      });
    }, 1000);
  };

  return (
    <div className="flex flex-col items-center justify-center h-screen bg-gray-950 text-white p-4 font-sans">
      <h1 className="text-6xl font-black mb-8 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500">
        RPS BATTLE
      </h1>
      
      <div className="flex gap-8 text-2xl mb-8 font-bold">
        <div className="bg-blue-900/50 px-6 py-2 rounded-full border border-blue-500">Player: {score.player}</div>
        <div className="bg-purple-900/50 px-6 py-2 rounded-full border border-purple-500">PC: {score.pc}</div>
        <div className="bg-yellow-900/50 px-6 py-2 rounded-full border border-yellow-500">Streak: {score.streak}</div>
      </div>

      <div className="relative w-full max-w-3xl aspect-video bg-gray-900 rounded-3xl overflow-hidden shadow-2xl border-4 border-gray-800">
        <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover scale-x-[-1]" />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full scale-x-[-1]" width={640} height={360} />
        
        <AnimatePresence>
          {gameState === 'Countdown' && (
            <motion.div 
              initial={{scale: 0, opacity: 0}} animate={{scale: 1, opacity: 1}} exit={{scale: 0, opacity: 0}}
              className="absolute inset-0 flex items-center justify-center text-9xl font-black text-white drop-shadow-2xl"
            >
              {countdown}
            </motion.div>
          )}
          {gameState === 'Result' && (
            <motion.div 
              initial={{opacity: 0, scale: 0.8}} animate={{opacity: 1, scale: 1}}
              className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 text-4xl font-bold gap-6"
            >
              <div className="flex gap-12">
                <div className="text-blue-400">You: <span className="text-white">{userGesture}</span></div>
                <div className="text-purple-400">PC: <span className="text-white">{pcGesture}</span></div>
              </div>
              <motion.div 
                initial={{scale: 0.5}} animate={{scale: 1.2}}
                className={`text-8xl font-black ${result === 'Win' ? 'text-green-500' : result === 'Lose' ? 'text-red-500' : 'text-yellow-500'}`}
              >
                {result}
              </motion.div>
              <button onClick={startGame} className="mt-8 px-10 py-4 bg-white text-black rounded-full text-2xl font-black hover:bg-gray-200 hover:scale-105 transition-all">Play Again</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {gameState === 'Idle' && (
        <motion.button 
          whileHover={{scale: 1.05}} whileTap={{scale: 0.95}}
          onClick={startGame} className="mt-8 px-16 py-6 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full text-5xl font-black shadow-lg"
        >
          START BATTLE
        </motion.button>
      )}
      {gameState === 'Detecting' && (
        <motion.div 
          initial={{opacity: 0}} animate={{opacity: 1}}
          className="mt-6 text-4xl font-black text-blue-400 animate-pulse tracking-widest"
        >
          SHOW YOUR GESTURE!
        </motion.div>
      )}
    </div>
  );
}
