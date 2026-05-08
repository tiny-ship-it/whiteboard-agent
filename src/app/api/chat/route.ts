import { openai } from '@ai-sdk/openai';
import { streamText } from 'ai';
import { z } from 'zod';

export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = await streamText({
    model: openai('gpt-4o-mini'),
    messages,
    system: `You are a whiteboard assistant. You help users draw diagrams on a canvas.
    You have tools to draw rectangles, circles, and arrows.
    When a user asks you to draw something, use the appropriate tool.
    Keep your verbal responses very brief and helpful.`,
    tools: {
      drawRectangle: {
        description: 'Draw a rectangle on the canvas',
        parameters: z.object({
          x: z.number(),
          y: z.number(),
          width: z.number(),
          height: z.number(),
          label: z.string().optional(),
        }),
        execute: async () => ({ success: true }),
      },
      drawCircle: {
        description: 'Draw a circle on the canvas',
        parameters: z.object({
          x: z.number(),
          y: z.number(),
          radius: z.number(),
          label: z.string().optional(),
        }),
        execute: async () => ({ success: true }),
      },
      drawArrow: {
        description: 'Draw an arrow on the canvas',
        parameters: z.object({
          fromX: z.number(),
          fromY: z.number(),
          toX: z.number(),
          toY: z.number(),
          label: z.string().optional(),
        }),
        execute: async () => ({ success: true }),
      },
      clearCanvas: {
        description: 'Clear the entire canvas',
        parameters: z.object({}),
        execute: async () => ({ success: true }),
      },
    } as any,
  });

  return result.toDataStreamResponse();
}
