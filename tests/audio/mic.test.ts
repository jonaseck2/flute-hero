import { describe, expect, it } from 'vitest';
import { micErrorMessage } from '../../src/audio/mic';

describe('micErrorMessage', () => {
  it('names the microphone when permission is denied', () => {
    expect(micErrorMessage(new DOMException('x', 'NotAllowedError'))).toContain('microphone');
  });
  it('names the microphone when no device is found', () => {
    expect(micErrorMessage(new DOMException('x', 'NotFoundError'))).toContain('microphone');
  });
  it('gives distinct texts for denied and missing', () => {
    expect(micErrorMessage(new DOMException('x', 'NotAllowedError'))).not.toBe(
      micErrorMessage(new DOMException('x', 'NotFoundError')),
    );
  });
  it('returns a non-empty string for any other error', () => {
    expect(micErrorMessage(new Error('x')).length).toBeGreaterThan(0);
    expect(micErrorMessage('nonsense').length).toBeGreaterThan(0);
  });
});
