// UI test of the shell the screens live in: tabs, switching, and what each screen mounts.
import React from 'react';
import { describe, expect, render, test, waitFor } from 'react-native-harness';
import { screen, userEvent } from '@react-native-harness/ui';
import App from '../App';

const TABS = ['gallery', 'logo'] as const;
type Tab = (typeof TABS)[number];

const MOUNT = { timeout: 20_000, interval: 250 };

// The gallery is thirty-odd live canvases; mounting the app per assertion times
// the device out. One mount per test, and the walk does its asserting in place.
function mounted(): Tab[] {
  return TABS.filter(tab => screen.queryByTestId(`screen-${tab}`) != null);
}

describe('example app shell', () => {
  test('opens on the gallery with a tab per screen', async () => {
    await render(<App />);

    for (const name of TABS) {
      expect(await screen.findByTestId(`tab-${name}`)).toBeTruthy();
    }
    expect(await screen.findByTestId('screen-gallery')).toBeTruthy();
    expect(mounted()).toEqual(['gallery']);
  });

  test('another tab takes the gallery down', async () => {
    await render(<App />);
    expect(await screen.findByTestId('screen-gallery')).toBeTruthy();

    await userEvent.press(await screen.findByTestId('tab-logo'));
    await waitFor(() => {
      expect(screen.queryByTestId('screen-gallery')).toBeFalsy();
    }, MOUNT);
  });
});
