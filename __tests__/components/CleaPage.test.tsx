/**
 * The /clea page (UI revamp, Ruling 4): a top-level route hosting the
 * full Clea conversation — the SAME CleaChat implementation as the
 * widget, in its page variant — with the figure column beside the
 * transcript. DashboardLayout is mocked to a passthrough shell (its
 * own stand-down of the floating widget on this route is layout
 * wiring, covered by the route's existence + this render).
 */
import { render, screen } from '@testing-library/react';
import { CleaAgentProvider } from '@/lib/clea-agent-context';
import CleaPage from '@/app/clea/page';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(navigator, 'mediaDevices', {
    value: {
      getUserMedia: jest.fn().mockResolvedValue({
        getAudioTracks: () => [{ label: 'mock-mic', stop: jest.fn() }],
        getTracks: () => [{ stop: jest.fn() }],
      }),
    },
    configurable: true,
  });
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!init) return { ok: true, json: async () => [] } as any;
    return { ok: true, body: null, json: async () => ({}) } as any;
  }) as any;
});

describe('/clea page', () => {
  it('renders the page heading and the full conversation surface', async () => {
    render(
      <CleaAgentProvider>
        <CleaPage />
      </CleaAgentProvider>,
    );

    // Level 1: the conversation's own header is an h2 with the same name.
    expect(screen.getByRole('heading', { name: 'Clea', level: 1 })).toBeInTheDocument();
    // The conversation is present immediately (no floating trigger to open).
    expect(screen.queryByRole('button', { name: 'Open Clea study assistant' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Message Clea')).toBeInTheDocument();
    // The shipped-capability greeting, not the old placeholder.
    expect(await screen.findByText(/quiz you from the bank/)).toBeInTheDocument();
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it('renders the figure column beside the transcript, empty state first', async () => {
    render(
      <CleaAgentProvider>
        <CleaPage />
      </CleaAgentProvider>,
    );

    expect(screen.getByRole('complementary', { name: 'Figures from Clea' })).toBeInTheDocument();
    expect(screen.getByText(/it appears here, beside the conversation/)).toBeInTheDocument();
  });

  it('renders a show_image figure in the column and a reference in the transcript', async () => {
    const history = [
      {
        id: 'hist-fig',
        role: 'assistant',
        parts: [
          { type: 'text', text: 'Here is the tracing from that question.' },
          {
            type: 'tool-show_image',
            toolCallId: 'call-fig',
            state: 'output-available',
            input: { questionId: 'q-ecg' },
            output: {
              found: true,
              questionId: 'q-ecg',
              images: [
                {
                  url: 'https://example.invalid/ecg.png',
                  caption: '12-lead ECG',
                  alt: '12-lead ECG',
                },
              ],
            },
          },
        ],
      },
    ];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!init) return { ok: true, json: async () => history } as any;
      return { ok: true, body: null, json: async () => ({}) } as any;
    }) as any;

    render(
      <CleaAgentProvider>
        <CleaPage />
      </CleaAgentProvider>,
    );

    // The figure itself renders in the column through the Figure primitive…
    const img = await screen.findByRole('img', { name: '12-lead ECG' });
    expect(img).toHaveAttribute('src', 'https://example.invalid/ecg.png');
    // …and the transcript carries the numbered reference in its place.
    // (Comma separator per the video-rules fix, audit V2 / Rule 31.)
    expect(screen.getByText(/Figure 1 · 12-lead ECG, shown in the figure column/)).toBeInTheDocument();
  });
});
