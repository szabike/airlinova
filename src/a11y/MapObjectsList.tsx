import type { WorldDataset } from '@/data/worldLoader';
import { useMapStore } from '@/state/mapStore';

interface MapObjectsListProps {
  world: WorldDataset | null;
}

/**
 * Accessible keyboard/screen-reader entry point for map objects (Section 5.8).
 * Visually hidden until focused via Tab so canvas objects are 100% reachable
 * without pointer coordinates.
 */
export function MapObjectsList({ world }: MapObjectsListProps) {
  const selectAirport = useMapStore((s) => s.selectAirport);
  const setCommandPaletteOpen = useMapStore((s) => s.setCommandPaletteOpen);

  const featuredHubs = ['VIE', 'LHR', 'CDG', 'JFK', 'DXB', 'HND', 'SIN', 'SYD'];

  return (
    <nav aria-label="Map objects quick access" className="map-a11y-skip-wrap">
      <button type="button" className="skip-link" onClick={() => setCommandPaletteOpen(true)}>
        Search all {world ? world.airports.length.toLocaleString() : ''} airports (Command K)
      </button>
      <ul className="sr-only">
        {featuredHubs.map((iata) => {
          const ap = world?.airportsByIata.get(iata);
          if (!ap) return null;
          return (
            <li key={ap.iata}>
              <button
                type="button"
                onClick={() => selectAirport(ap.iata, { lon: ap.lon, lat: ap.lat, zoom: 6.2 })}
              >
                Inspect {ap.city} ({ap.iata}) — {ap.name}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
