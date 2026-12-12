# Fixtures

Each `*.xml` file is one CoT event shaped like the WASP 5.8.0.1 events posted in
https://github.com/dfpc-coe/CloudTAK/issues/1984 (2026-12-09). Attribute names and values come from
those captures. The uid, coordinates, callsign owner and times are placeholders.

`real-structure-children.xml` is a structure from a Data Sync on a test server, captured 2026-12-10, with two requests, a search,
an entry, three floors and two victims. It confirms the child elements `requests/request`, `searches/searche`,
`structureEntry`, `structureFloors/structureFloor` and `victims/victim`. Its count attributes are 0 although two confirmed
victims are inside, because ATAK tallies the counts from the victims (see `lib/parse.ts`).
`real-structure-live.feature.json` and `real-structure-datasync.feature.json` are the stored features as the browser
held them on a test server, one received live and one from a Data Sync, copied from the CloudTAK Debug tab.

`real-*.xml` are events as TAK Server returned them from a Data Sync on a test server on 2026-12-10, one for each of
shelter, victim, vehicle, hazard and extra, and three `other` types. They have no children, because the markers were
dropped with default values.

The names, uids, Data Sync ids and server ids in the `real-*` files were replaced with placeholders before this repository was
published. The structure of each event is unchanged.
