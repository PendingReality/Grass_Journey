# Grass Journey

A study on Journey movement mechanics and infinite grass TSL shaders.

## Features

- **WebGPU Renderer** with WebGL fallback
- **TSL Instanced Grass** - 45k instances per tile with LOD system
- **Procedural Terrain** - FBM hills, ridges, valleys
- **Journey-style Controller** - Walk, run, slope sliding, floaty jump
- **Incremental Tile Loading** - Prevents frame hitching

## Controls

| Key | Action |
|-----|--------|
| WASD | Move |
| Shift | Slide / accelerate downhill |
| Space | Jump / float (energy-based) |

## Run

```bash
npm install
npm run dev
```

## License

MIT
