'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useChat } from '@ai-sdk/react';
import { Mic, MicOff, Trash2, Send, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const Excalidraw = dynamic(
  async () => (await import('@excalidraw/excalidraw')).Excalidraw,
  {
    ssr: false,
  },
);

// Helper to generate IDs
const generateId = () => Math.random().toString(36).substr(2, 9);

export default function Whiteboard() {
  const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const { messages, input, handleInputChange, handleSubmit, isLoading, addToolResult } = useChat({
    maxAutomaticRoundtrips: 5,
    async onToolCall({ toolCall }) {
      if (toolCall.toolName === 'drawRectangle') {
        const { x, y, width, height, label } = toolCall.args as any;
        drawRectangle(x, y, width, height, label);
        return { success: true };
      }
      if (toolCall.toolName === 'drawCircle') {
        const { x, y, radius, label } = toolCall.args as any;
        drawCircle(x, y, radius, label);
        return { success: true };
      }
      if (toolCall.toolName === 'drawArrow') {
        const { fromX, fromY, toX, toY, label } = toolCall.args as any;
        drawArrow(fromX, fromY, toX, toY, label);
        return { success: true };
      }
      if (toolCall.toolName === 'clearCanvas') {
        clearCanvas();
        return { success: true };
      }
    },
  });

  // Whiteboard drawing functions
  const drawRectangle = (x: number, y: number, width: number, height: number, label?: string) => {
    if (!excalidrawAPI) return;
    const elements = [
      {
        type: 'rectangle',
        x,
        y,
        width,
        height,
        strokeColor: '#71717a', // zinc-500
        backgroundColor: 'transparent',
        fillStyle: 'hachure',
        strokeWidth: 1,
        strokeStyle: 'solid',
        roughness: 1,
        opacity: 100,
        id: generateId(),
      },
    ];
    if (label) {
      elements.push({
        type: 'text',
        x: x + width / 2 - (label.length * 5),
        y: y + height / 2 - 10,
        text: label,
        fontSize: 20,
        fontFamily: 1,
        textAlign: 'center',
        verticalAlign: 'middle',
        strokeColor: '#71717a',
        id: generateId(),
      } as any);
    }
    excalidrawAPI.updateScene({
      elements: [...excalidrawAPI.getSceneElements(), ...elements],
    });
  };

  const drawCircle = (x: number, y: number, radius: number, label?: string) => {
    if (!excalidrawAPI) return;
    const elements = [
      {
        type: 'ellipse',
        x: x - radius,
        y: y - radius,
        width: radius * 2,
        height: radius * 2,
        strokeColor: '#71717a',
        backgroundColor: 'transparent',
        fillStyle: 'hachure',
        strokeWidth: 1,
        strokeStyle: 'solid',
        roughness: 1,
        opacity: 100,
        id: generateId(),
      },
    ];
    if (label) {
      elements.push({
        type: 'text',
        x: x - (label.length * 5),
        y: y - 10,
        text: label,
        fontSize: 20,
        fontFamily: 1,
        textAlign: 'center',
        verticalAlign: 'middle',
        strokeColor: '#71717a',
        id: generateId(),
      } as any);
    }
    excalidrawAPI.updateScene({
      elements: [...excalidrawAPI.getSceneElements(), ...elements],
    });
  };

  const drawArrow = (fromX: number, fromY: number, toX: number, toY: number, label?: string) => {
    if (!excalidrawAPI) return;
    const elements = [
      {
        type: 'arrow',
        x: fromX,
        y: fromY,
        points: [[0, 0], [toX - fromX, toY - fromY]],
        strokeColor: '#71717a',
        strokeWidth: 1,
        strokeStyle: 'solid',
        roughness: 1,
        opacity: 100,
        id: generateId(),
      },
    ];
    if (label) {
      elements.push({
        type: 'text',
        x: (fromX + toX) / 2,
        y: (fromY + toY) / 2 - 20,
        text: label,
        fontSize: 16,
        fontFamily: 1,
        strokeColor: '#71717a',
        id: generateId(),
      } as any);
    }
    excalidrawAPI.updateScene({
      elements: [...excalidrawAPI.getSceneElements(), ...elements],
    });
  };

  const clearCanvas = () => {
    if (!excalidrawAPI) return;
    excalidrawAPI.updateScene({ elements: [] });
  };

  // Speech Recognition
  useEffect(() => {
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        handleInputChange({ target: { value: transcript } } as any);
        // Auto-submit
        setTimeout(() => {
           const form = document.getElementById('chat-form') as HTMLFormElement;
           form?.requestSubmit();
        }, 500);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, [handleInputChange]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      setIsListening(true);
      recognitionRef.current?.start();
    }
  };

  return (
    <div className="flex flex-col h-screen w-full bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      {/* Header */}
      <header className="h-14 border-b border-zinc-800 flex items-center justify-between px-6 bg-zinc-900/50 backdrop-blur-md z-10">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-zinc-500 animate-pulse" />
          <h1 className="text-sm font-medium tracking-tight">Whiteboard Agent</h1>
        </div>
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={clearCanvas} className="text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800">
            <Trash2 className="w-4 h-4 mr-2" />
            Clear
          </Button>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        {/* Left: Whiteboard */}
        <div className="flex-1 relative bg-zinc-900">
          <Excalidraw
            excalidrawAPI={(api: any) => setExcalidrawAPI(api)}
            theme="dark"
            UIOptions={{
              canvasActions: {
                loadScene: false,
                saveToActiveFile: false,
                export: false,
                saveAsImage: false,
              },
            }}
          />
        </div>

        {/* Right: Chat Sidebar */}
        <aside className="w-[350px] border-l border-zinc-800 bg-zinc-950 flex flex-col">
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4">
              {messages.length === 0 && (
                <div className="py-12 text-center space-y-2">
                  <p className="text-zinc-500 text-sm">No messages yet.</p>
                  <p className="text-zinc-600 text-xs">Try saying "Draw a rectangle with label 'Start'"</p>
                </div>
              )}
              {messages.map((m) => (
                <div key={m.id} className={cn(
                  "flex flex-col gap-1",
                  m.role === 'user' ? "items-end" : "items-start"
                )}>
                  <div className={cn(
                    "px-3 py-2 rounded-2xl text-sm max-w-[85%]",
                    m.role === 'user' 
                      ? "bg-zinc-100 text-zinc-900 rounded-tr-none" 
                      : "bg-zinc-800 text-zinc-100 rounded-tl-none border border-zinc-700"
                  )}>
                    {m.content}
                  </div>
                  {m.toolInvocations?.map((toolInvocation: any) => {
                    const { toolName, toolCallId, state } = toolInvocation;
                    if (state === 'result') return null;
                    return (
                      <div key={toolCallId} className="text-[10px] text-zinc-500 flex items-center gap-1 ml-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Executing {toolName}...
                      </div>
                    );
                  })}
                </div>
              ))}
              {isLoading && (
                 <div className="flex items-center gap-2 text-zinc-500">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span className="text-xs">Agent is thinking...</span>
                 </div>
              )}
            </div>
          </ScrollArea>

          {/* Input Area */}
          <div className="p-4 border-t border-zinc-800 bg-zinc-900/30">
            <form id="chat-form" onSubmit={handleSubmit} className="flex flex-col gap-2">
              <div className="relative">
                <Input
                  value={input}
                  onChange={handleInputChange}
                  placeholder="Ask me to draw..."
                  className="bg-zinc-900 border-zinc-800 text-zinc-100 focus-visible:ring-zinc-700 pr-10"
                />
                <Button 
                  type="button"
                  variant="ghost" 
                  size="icon" 
                  onClick={toggleListening}
                  className={cn(
                    "absolute right-1 top-1 h-8 w-8 hover:bg-zinc-800",
                    isListening ? "text-red-500" : "text-zinc-500"
                  )}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </Button>
              </div>
              <div className="flex justify-between items-center">
                <p className="text-[10px] text-zinc-600">Press enter to send or use voice</p>
                <Button type="submit" size="sm" className="bg-zinc-100 text-zinc-900 hover:bg-zinc-200">
                  <Send className="w-3.5 h-3.5 mr-2" />
                  Send
                </Button>
              </div>
            </form>
          </div>
        </aside>
      </main>
    </div>
  );
}
