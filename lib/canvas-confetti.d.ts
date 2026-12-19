// Minimal types for canvas-confetti 1.9.4, which ships none. Only what lib/confetti.ts uses.
declare module "canvas-confetti" {
  export interface ConfettiOptions {
    particleCount?: number;
    angle?: number;
    spread?: number;
    startVelocity?: number;
    decay?: number;
    gravity?: number;
    drift?: number;
    ticks?: number;
    origin?: { x?: number; y?: number };
    colors?: string[]; // hex only
    shapes?: string[];
    scalar?: number;
    zIndex?: number;
    disableForReducedMotion?: boolean;
  }
  export interface ConfettiGlobalOptions {
    resize?: boolean;
    useWorker?: boolean;
    disableForReducedMotion?: boolean;
  }
  export interface ConfettiInstance {
    (options?: ConfettiOptions): Promise<null> | null;
    reset(): void;
  }
  interface Confetti {
    (options?: ConfettiOptions): Promise<null> | null;
    create(canvas: HTMLCanvasElement, options?: ConfettiGlobalOptions): ConfettiInstance;
    reset(): void;
  }
  const confetti: Confetti;
  export default confetti;
}
