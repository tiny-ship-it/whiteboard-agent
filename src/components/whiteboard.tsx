'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Mic, MicOff, Trash2, Loader2, Phone, PhoneOff } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';

// Dynamically import Excalidraw to avoid SSR issues
const Excalidraw = dynamic(
  () => import('@excalidraw/excalidraw').then((mod) => mod.Excalidraw),
  { ssr: false }
);

export default function Whiteboard() {
  const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const dataChannel = useRef<RTCDataChannel | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const audioStream = useRef<MediaStream | null>(null);

  // --- Whiteboard Tools ---

  const clearCanvas = useCallback(() => {
    if (excalidrawAPI) {
      excalidrawAPI.updateScene({ elements: [] });
    }
    return { success: true };
  }, [excalidrawAPI]);

  const drawRectangle = useCallback((args: { x: number, y: number, width: number, height: number, color?: string }) => {
    if (!excalidrawAPI) return { error: "Canvas not ready" };
    
    const { x, y, width, height, color = "#000" } = args;
    const newElement = {
      type: "rectangle",
      x,
      y,
      width,
      height,
      strokeColor: color,
      backgroundColor: "transparent",
      fillStyle: "hachure",
      strokeWidth: 1,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      roundness: null,
    };

    const currentElements = excalidrawAPI.getSceneElements();
    excalidrawAPI.updateScene({
      elements: [...currentElements, newElement],
    });
    
    return { success: true };
  }, [excalidrawAPI]);

  const drawCircle = useCallback((args: { x: number, y: number, radius: number, color?: string }) => {
    if (!excalidrawAPI) return { error: "Canvas not ready" };
    
    const { x, y, radius, color = "#000" } = args;
    const newElement = {
      type: "ellipse",
      x: x - radius,
      y: y - radius,
      width: radius * 2,
      height: radius * 2,
      strokeColor: color,
      backgroundColor: "transparent",
      fillStyle: "hachure",
      strokeWidth: 1,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
    };

    const currentElements = excalidrawAPI.getSceneElements();
    excalidrawAPI.updateScene({
      elements: [...currentElements, newElement],
    });
    
    return { success: true };
  }, [excalidrawAPI]);

  const drawArrow = useCallback((args: { x1: number, y1: number, x2: number, y2: number, color?: string }) => {
    if (!excalidrawAPI) return { error: "Canvas not ready" };
    
    const { x1, y1, x2, y2, color = "#000" } = args;
    const newElement = {
      type: "arrow",
      x: x1,
      y: y1,
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
      points: [[0, 0], [x2 - x1, y2 - y1]],
      strokeColor: color,
      strokeWidth: 1,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
    };

    const currentElements = excalidrawAPI.getSceneElements();
    excalidrawAPI.updateScene({
      elements: [...currentElements, newElement],
    });
    
    return { success: true };
  }, [excalidrawAPI]);

  // --- Realtime API Connection ---

  const handleToolCall = useCallback((toolCall: any) => {
    const { name, arguments: argsString, call_id } = toolCall;
    const args = JSON.parse(argsString);
    console.log(`Tool call: ${name}`, args);

    let result: any;
    switch (name) {
      case "drawRectangle": result = drawRectangle(args); break;
      case "drawCircle": result = drawCircle(args); break;
      case "drawArrow": result = drawArrow(args); break;
      case "clearCanvas": result = clearCanvas(); break;
      default: result = { error: "Unknown tool" };
    }

    // Send result back through data channel
    if (dataChannel.current && dataChannel.current.readyState === 'open') {
      dataChannel.current.send(JSON.stringify({
        type: "conversation.item.create",
        item: {
          type: "function_call_output",
          call_id,
          output: JSON.stringify(result),
        }
      }));
      dataChannel.current.send(JSON.stringify({ type: "response.create" }));
    }
  }, [drawRectangle, drawCircle, drawArrow, clearCanvas]);

  const connectToRealtime = async () => {
    try {
      setIsConnecting(true);
      
      const res = await fetch('/api/session', { method: 'POST' });
      const data = await res.json();
      const EPHEMERAL_KEY = data.client_secret.value;

      const pc = new RTCPeerConnection();
      peerConnection.current = pc;

      // Set up remote audio
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      pc.ontrack = (e) => {
        audioEl.srcObject = e.streams[0];
      };

      // Set up local audio
      const ms = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStream.current = ms;
      pc.addTrack(ms.getTracks()[0]);

      // Set up data channel
      const dc = pc.createDataChannel('oai-events');
      dataChannel.current = dc;

      dc.onopen = () => {
        setIsConnected(true);
        setIsConnecting(false);
        console.log('Data channel open');
        
        // Update session with tools
        dc.send(JSON.stringify({
          type: "session.update",
          session: {
            tools: [
              {
                type: "function",
                name: "drawRectangle",
                description: "Draw a rectangle. x and y are top-left coordinates.",
                parameters: {
                  type: "object",
                  properties: {
                    x: { type: "number" },
                    y: { type: "number" },
                    width: { type: "number" },
                    height: { type: "number" },
                    color: { type: "string" }
                  },
                  required: ["x", "y", "width", "height"]
                }
              },
              {
                type: "function",
                name: "drawCircle",
                description: "Draw a circle/ellipse centered at x,y.",
                parameters: {
                  type: "object",
                  properties: {
                    x: { type: "number" },
                    y: { type: "number" },
                    radius: { type: "number" },
                    color: { type: "string" }
                  },
                  required: ["x", "y", "radius"]
                }
              },
              {
                type: "function",
                name: "drawArrow",
                description: "Draw an arrow from x1,y1 to x2,y2.",
                parameters: {
                  type: "object",
                  properties: {
                    x1: { type: "number" },
                    y1: { type: "number" },
                    x2: { type: "number" },
                    y2: { type: "number" },
                    color: { type: "string" }
                  },
                  required: ["x1", "y1", "x2", "y2"]
                }
              },
              {
                type: "function",
                name: "clearCanvas",
                description: "Clear the whiteboard.",
                parameters: { type: "object", properties: {} }
              }
            ],
            tool_choice: "auto",
            instructions: "You are a whiteboard assistant. Help the user draw shapes. When they ask to draw something, use the tools provided. You can see the canvas through their descriptions. Be helpful and friendly."
          }
        }));
      };

      dc.onmessage = (e) => {
        const event = JSON.parse(e.data);
        if (event.type === "response.function_call_arguments.done") {
          handleToolCall(event);
        }
        if (event.type === "input_audio_buffer.speech_started") {
          setIsSpeaking(true);
        }
        if (event.type === "input_audio_buffer.speech_stopped") {
          setIsSpeaking(false);
        }
      };

      // WebRTC offer/answer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const baseUrl = 'https://api.openai.com/v1/realtime';
      const model = 'gpt-4o-realtime-preview-2024-12-17';
      const sdpResponse = await fetch(`${baseUrl}?model=${model}`, {
        method: 'POST',
        body: offer.sdp,
        headers: {
          Authorization: `Bearer ${EPHEMERAL_KEY}`,
          'Content-Type': 'application/sdp',
        },
      });

      const answer = {
        type: 'answer' as RTCSdpType,
        sdp: await sdpResponse.text(),
      };
      await pc.setRemoteDescription(answer);

    } catch (error) {
      console.error('Connection error:', error);
      setIsConnecting(false);
    }
  };

  const disconnect = () => {
    if (peerConnection.current) {
      peerConnection.current.close();
    }
    if (audioStream.current) {
      audioStream.current.getTracks().forEach(t => t.stop());
    }
    setIsConnected(false);
  };

  return (
    <div className="flex flex-col h-screen w-full bg-zinc-50 text-zinc-900 overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-white z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-zinc-900 rounded-lg flex items-center justify-center">
            <div className="w-4 h-4 border-2 border-white rounded-sm" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900">Whiteboard Agent</h1>
        </div>
        
        <div className="flex items-center gap-3">
          {isConnected ? (
            <Button 
              variant="outline" 
              onClick={disconnect}
              className="rounded-full border-zinc-200 hover:bg-zinc-100 text-zinc-600 gap-2"
            >
              <PhoneOff className="w-4 h-4" />
              <span className="hidden sm:inline">End Call</span>
            </Button>
          ) : (
            <Button 
              onClick={connectToRealtime}
              disabled={isConnecting}
              className="rounded-full bg-zinc-900 hover:bg-zinc-800 text-white gap-2 px-6"
            >
              {isConnecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              <span>{isConnecting ? 'Connecting...' : 'Start Voice'}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Main Area */}
      <main className="flex-1 relative">
        <div className="absolute inset-0 z-0">
          <Excalidraw 
            excalidrawAPI={(api) => setExcalidrawAPI(api)}
            UIOptions={{
              canvasActions: {
                toggleTheme: false,
                export: false,
                loadScene: false,
                saveAsImage: false,
              },
            }}
            initialData={{
              appState: {
                viewBackgroundColor: "#fafafa",
                currentItemStrokeColor: "#18181b",
              }
            }}
          />
        </div>

        {/* Floating Voice Indicator */}
        {isConnected && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-4">
            <div className={`
              w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300
              ${isSpeaking ? 'bg-zinc-900 scale-110 shadow-xl' : 'bg-zinc-200 shadow-md'}
            `}>
              {isSpeaking ? (
                <Mic className="w-8 h-8 text-white animate-pulse" />
              ) : (
                <Mic className="w-8 h-8 text-zinc-500" />
              )}
            </div>
            <div className="bg-white/80 backdrop-blur-md border border-zinc-200 px-4 py-2 rounded-full text-sm font-medium text-zinc-600 shadow-lg">
              {isSpeaking ? 'Agent is listening...' : 'Say something like "Draw a blue circle"'}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Toolbar Overlay - Optional enhancement */}
      <div className="sm:hidden absolute bottom-6 right-6 z-30">
        <Button 
          size="icon" 
          variant="secondary" 
          onClick={() => clearCanvas()}
          className="rounded-full w-12 h-12 shadow-lg bg-white border border-zinc-200"
        >
          <Trash2 className="w-5 h-5 text-zinc-600" />
        </Button>
      </div>
    </div>
  );
}
