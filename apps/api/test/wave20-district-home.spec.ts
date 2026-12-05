import assert from 'node:assert/strict';
import test from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { FeedService } from '../src/modules/feeds/feed.service';
import { DistrictHomeService } from '../src/modules/districts/district-home.service';

test('district homes come from the feed and do not grant consent', () => {
  const homes = new DistrictHomeService(new FeedService());

  const nextgen = homes.home('nextgen') as {
    consentGranted: boolean;
    guides: unknown[];
    collections: Array<{ title: string; itemCount: number }>;
    source: string;
  };
  assert.equal(nextgen.source, 'feed');
  assert.equal(nextgen.consentGranted, false);
  assert.equal(nextgen.guides.length, 0);
  assert.ok(nextgen.collections.length > 0);
  assert.equal(nextgen.collections[0].itemCount, 0);

  const vively = homes.home('vively') as {
    circles: Array<{ isLive: boolean; attendeeCount: number; host: string }>;
    focus: { progressLabel: string };
  };
  assert.equal(vively.focus.progressLabel, 'Cycle tracking is not connected');
  for (const circle of vively.circles) {
    assert.equal(circle.isLive, false);
    assert.equal(circle.attendeeCount, 0);
    assert.equal(circle.host, 'Not listed on the district feed');
  }

  const thrive = homes.home('thrivemen') as { source: string; topics: unknown[] };
  const fit = homes.home('fitcircle') as { line: string };
  assert.equal(thrive.source, 'feed');
  assert.ok(thrive.topics.length > 0);
  assert.match(fit.line, /FitCircle district feed/);

  assert.throws(() => homes.home('not-a-district'), NotFoundException);
});
