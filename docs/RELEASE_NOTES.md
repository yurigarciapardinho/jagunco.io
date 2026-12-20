## Jagunco 1.1.2

- Atualiza o servidor WebSocket para `ws 8.23.4`, que corrige o
  [CVE-2026-140009](https://github.com/advisories/GHSA-37g9-w4hg-h9qr).
- Atualiza `dotenv` para 18.0.10 e `msgpack-lite` para 0.2.2.
- Alinha o Playwright 1.65.0 à imagem usada no build e atualiza as
  Actions de Buildx e atestação.
- Mantém Node 26.13.1 como runtime principal e Node 24.22.3 na matriz
  de compatibilidade.

A instalação e a atualização usam a imagem por digest registrada em
`game-manifest.json`. A publicação desta release é independente da
implantação na EC2.
