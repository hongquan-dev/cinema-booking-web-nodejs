import type { BeanDef, JType } from './jackson';

/**
 * Jackson views of the JPA entities that the catalog endpoints deserialize.
 * `knownOrder` is the property order Jackson prints in UnrecognizedPropertyException
 * (captured from the running Java backend).
 */
const PKG = 'com.example.cinema_booking_backend';

const str: JType = { kind: 'string' };
const int: JType = { kind: 'int' };
const uuid: JType = { kind: 'uuid' };
const ldt: JType = { kind: 'localDateTime' };
const strList: JType = { kind: 'stringList' };

export const POST_STATUS: JType = {
  kind: 'enum',
  cls: `${PKG}.enums.post.PostStatus`,
  values: ['DRAFT', 'PUBLISHED', 'HIDDEN'],
  keys: ['DRAFT', 'HIDDEN', 'PUBLISHED'],
};

export const POST_CATEGORY: JType = {
  kind: 'enum',
  cls: `${PKG}.enums.post.PostCategory`,
  values: ['NEWS', 'PROMOTION', 'FESTIVAL', 'ANNOUNCEMENT'],
  keys: ['FESTIVAL', 'PROMOTION', 'ANNOUNCEMENT', 'NEWS'],
};

export const MOVIE_BEAN: BeanDef = {
  cls: `${PKG}.entity.Movie`,
  props: {
    id: uuid,
    movieName: str,
    description: str,
    ageRating: int,
    duration: int,
    // @JsonFormat(shape = STRING, pattern = "yyyy-MM-dd")
    releaseDate: { kind: 'localDate', pattern: true },
    posterUrl: str,
    // not in the Java entity: added by the NestJS backend (migrations/006-movie-trailer.sql)
    trailerUrl: str,
    selectedGenres: strList,
    selectedFormats: strList,
    selectedLanguages: strList,
    selectedDirectors: strList,
    selectedActors: strList,
    selectedCountries: strList,
    createdAt: ldt,
    updatedAt: ldt,
  },
  knownOrder: [
    'selectedLanguages',
    'selectedFormats',
    'posterUrl',
    'selectedGenres',
    'selectedDirectors',
    'updatedAt',
    'duration',
    'releaseDate',
    'selectedActors',
    'id',
    'description',
    'selectedCountries',
    'movieName',
    'ageRating',
    'createdAt',
    'trailerUrl',
  ],
};

export const POST_BEAN: BeanDef = {
  cls: `${PKG}.entity.Post`,
  props: {
    id: uuid,
    title: str,
    description: str,
    content: str,
    thumbnailUrl: str,
    status: POST_STATUS,
    category: POST_CATEGORY,
    createdAt: ldt,
    updatedAt: ldt,
  },
  knownOrder: ['status', 'thumbnailUrl', 'title', 'content', 'id', 'description', 'category', 'createdAt', 'updatedAt'],
};

// The following are only read through Spring's ObjectMapper (unknown properties ignored, every
// failure -> 401), so knownOrder is never printed.

export const CINEMA_BEAN: BeanDef = {
  cls: `${PKG}.entity.Cinema`,
  props: { id: uuid, name: str, address: str, phoneNumber: str, createdAt: ldt, updatedAt: ldt },
  knownOrder: [],
};

export const ROOM_BEAN: BeanDef = {
  cls: `${PKG}.entity.Room`,
  props: {
    id: uuid,
    cinema: { kind: 'bean', bean: CINEMA_BEAN },
    name: str,
    roomType: str,
    rowsCount: int,
    colsCount: int,
    totalSeats: int,
    createdAt: ldt,
    updatedAt: ldt,
  },
  knownOrder: [],
};

export const SEAT_BEAN: BeanDef = {
  cls: `${PKG}.entity.Seat`,
  props: {
    id: uuid,
    room: { kind: 'bean', bean: ROOM_BEAN },
    rowIndex: int,
    colIndex: int,
    seatNumber: str,
    seatType: str,
    colorCode: str,
    extraPrice: { kind: 'decimal' },
    isActive: { kind: 'boolean' },
    // getter-only, but Jackson infers the private field as mutator
    createdAt: ldt,
    updatedAt: ldt,
  },
  knownOrder: [],
};

export const MOVIE_SHOW_DATE_BEAN: BeanDef = {
  cls: `${PKG}.entity.MovieShowDate`,
  props: { id: uuid, showDate: { kind: 'localDate', pattern: false } },
  knownOrder: [],
};
