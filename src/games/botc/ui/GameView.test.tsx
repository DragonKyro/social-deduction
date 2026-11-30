import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/store/gameStore';
import { botcModule } from '../module';
import { buildRiggedState } from '../setup';
import { BotcGameView } from './GameView';

afterEach(() => {
  act(() => useGameStore.getState().clearGame());
  cleanup();
  vi.useRealTimers();
});

describe('Blood on the Clocktower UI', () => {
  it('renders the setup token reveal and transitions to Night 1 when acknowledged', () => {
    const s = buildRiggedState({
      roles: ['washerwoman', 'chef', 'empath', 'poisoner', 'imp'],
    });
    act(() =>
      useGameStore
        .getState()
        .startLocalGame(botcModule, s, 0, { aiSeats: [1, 2, 3, 4] }),
    );
    render(<BotcGameView />);

    expect(screen.getByRole('heading', { name: 'Blood on the Clocktower' })).toBeTruthy();
    expect(screen.getAllByText('Washerwoman').length).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole('button', { name: /I Have Seen My Role/i }),
    );
    expect(useGameStore.getState().publicView?.view.seats[0].hasAckedSetup).toBe(true);
  });

  it('opens and closes the Trouble Brewing script reference modal', () => {
    const s = buildRiggedState({
      roles: ['washerwoman', 'chef', 'empath', 'poisoner', 'imp'],
    });
    act(() =>
      useGameStore
        .getState()
        .startLocalGame(botcModule, s, 0, { aiSeats: [1, 2, 3, 4] }),
    );
    render(<BotcGameView />);

    fireEvent.click(screen.getByRole('button', { name: /Trouble Brewing Script/i }));
    expect(screen.getByText(/Trouble Brewing — Reference Sheet/i)).toBeTruthy();
    expect(screen.getByText('Scarlet Woman')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Close ✕/i }));
    expect(screen.queryByText(/Trouble Brewing — Reference Sheet/i)).toBeNull();
  });

  it('renders an all-AI game from setup to gameOver without crashing', () => {
    vi.useFakeTimers();
    const cfg = botcModule.defaultConfig(5);
    const s = botcModule.createInitialState({ ...cfg, seed: 42 });

    act(() =>
      useGameStore
        .getState()
        .startLocalGame(botcModule, s, null, { aiSeats: [0, 1, 2, 3, 4] }),
    );
    render(<BotcGameView />);

    const seenPhases = new Set<string>();
    for (
      let i = 0;
      i < 600 && !useGameStore.getState().module?.isFinished(useGameStore.getState().privateState);
      i++
    ) {
      act(() => {
        vi.advanceTimersByTime(700);
      });
      const phase = (useGameStore.getState().publicView?.view as { phase: string })?.phase;
      if (phase) seenPhases.add(phase);
    }

    expect(seenPhases).toContain('night');
    expect(seenPhases).toContain('day');
    expect(seenPhases).toContain('gameOver');
    expect(screen.getByText(/Triumphs!/i)).toBeTruthy();
  });
});
