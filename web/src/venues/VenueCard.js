import { formatPaise } from '../lib/money';
import { SPORT_NAMES } from '../lib/sports';
import { Link } from '../ui/Link';
import { VenuePicture } from './VenuePicture';

const MOST_COURTS_DRAWN = 4;

export function VenueCard({ venue, sport }) {
  const drawn = sport ? [sport] : venue.sports.slice(0, MOST_COURTS_DRAWN);
  return (
    <li className="venue-card">
      <div className="venue-card-art">
        <VenuePicture imageUrl={venue.imageUrl} sports={drawn} />
      </div>
      <div className="venue-card-text">
        <h3>
          <Link href={`/venues/${venue.id}${sport ? `?sport=${sport}` : ''}`}>{venue.name}</Link>
        </h3>
        <p className="soft">
          {venue.area}, {venue.city}
        </p>
        <p className="venue-card-sports">
          {venue.sports.map((name) => SPORT_NAMES[name]).join(', ')}{' '}
          <span className="soft">
            · {venue.courtCount} {venue.courtCount === 1 ? 'court' : 'courts'}
          </span>
        </p>
      </div>
      <p className="venue-card-price">
        {venue.fromPricePaise === null ? (
          <span className="soft">No price yet</span>
        ) : (
          <>
            <span className="soft">from</span> <span className="figure">{formatPaise(venue.fromPricePaise)}</span>
          </>
        )}
      </p>
    </li>
  );
}
