# ChatGPT Scraper

A TypeScript script that uses the Kernel SDK to automate browser interactions with ChatGPT using computer controls (mouse clicks, keyboard input) and Playwright for response extraction.

## Prerequisites

- [Bun](https://bun.sh/) runtime
- A Kernel API key (set as `KERNEL_API_KEY` environment variable)

## Installation

```bash
bun install
```

## Usage

```bash
KERNEL_API_KEY=your_api_key bun run index.ts
```

## How it works

1. Creates a browser session with stealth mode and a 5-minute inactivity timeout
2. Navigates to chatgpt.com
3. Clicks on the input field and types a query
4. Clicks on the "Search" option to enable web search
5. Clicks the send button to submit the query
6. Uses Playwright to wait for streaming to complete and extract the response

Screenshots are saved to the `./screenshots` directory.

## Coordinate System Notes

The Kernel computer control API uses screen/display coordinates that include the browser chrome (tabs, address bar, etc.). When determining where to click, it's often easier to work with viewport coordinates and then apply an offset.

Based on testing, there is approximately an 87 pixel Y-offset between viewport and screen coordinates. The `viewportToScreen()` helper function handles this conversion.

## No Bot Detection

The script uses Kernel's stealth mode browser, which successfully bypasses ChatGPT's bot detection mechanisms. No CAPTCHA or login requirements were encountered during testing.
