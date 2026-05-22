require('../testUtils');
const assert = require('assert');
const { setupTestDBPath } = require('../testUtils');
const { table } = require('#src/resources/databases');
const { setMainIsWorker } = require('#js/server/threads/manageThreads');
const { RequestTarget } = require('#src/resources/RequestTarget');
const { AUTOCAST_COMMON_STRINGS } = require('#src/utility/common_utils');

// Regression test: a PATCH/PUT to /<Resource>/undefined (a common client bug
// where an `id` variable is accidentally undefined and substituted into the URL
// — and also "null", "true", "NaN", etc.) must reject with a clear 400 for
// numeric primary keys. String/ID/Any primary keys still accept the literal,
// since those are valid string values someone may legitimately want to store.
describe('Primary keys from URL paths', () => {
	let DogIntTable, DogStringTable, DogAnyTable;

	before(function () {
		setupTestDBPath();
		setMainIsWorker(true);
		DogIntTable = table({
			table: 'DogInt',
			database: 'literalPK',
			attributes: [
				{ name: 'id', isPrimaryKey: true, type: 'Int' },
				{ name: 'name', type: 'String' },
			],
		});
		DogStringTable = table({
			table: 'DogString',
			database: 'literalPK',
			attributes: [
				{ name: 'id', isPrimaryKey: true, type: 'String' },
				{ name: 'name', type: 'String' },
			],
		});
		DogAnyTable = table({
			table: 'DogAny',
			database: 'literalPK',
			attributes: [
				{ name: 'id', isPrimaryKey: true },
				{ name: 'name', type: 'String' },
			],
		});
		DogIntTable.loadAsInstance = false;
		DogStringTable.loadAsInstance = false;
		DogAnyTable.loadAsInstance = false;
	});

	const literals = Object.keys(AUTOCAST_COMMON_STRINGS);

	describe('numeric primary keys reject JS-keyword literals', () => {
		for (const literal of literals) {
			it(`rejects PATCH to /DogInt/${literal} with 400`, async function () {
				const target = new RequestTarget(literal);
				await assert.rejects(
					async () => DogIntTable.patch(target, { name: 'Fido' }, {}),
					(err) => err.statusCode === 400 && err.message.includes(`"${literal}"`) && /expecting Int/.test(err.message)
				);
			});

			it(`rejects PUT to /DogInt/${literal} with 400`, async function () {
				const target = new RequestTarget(literal);
				await assert.rejects(
					async () => DogIntTable.put(target, { name: 'Fido' }, {}),
					(err) => err.statusCode === 400 && err.message.includes(`"${literal}"`) && /expecting Int/.test(err.message)
				);
			});
		}

		it('still accepts ordinary numeric primary keys', async function () {
			const target = new RequestTarget('42');
			await DogIntTable.put(target, { name: 'Rex' }, {});
			const retrieved = await DogIntTable.get(42);
			assert.equal(retrieved.name, 'Rex');
		});
	});

	describe('string primary keys still allow JS-keyword literals', () => {
		// Someone may legitimately want to store a record with id = "undefined".
		for (const literal of ['undefined', 'null', 'true', 'NaN']) {
			it(`accepts PUT to /DogString/${literal}`, async function () {
				const target = new RequestTarget(literal);
				await DogStringTable.put(target, { name: `Fido-${literal}` }, {});
				const retrieved = await DogStringTable.get(literal);
				assert.equal(retrieved.name, `Fido-${literal}`);
			});
		}
	});
});
