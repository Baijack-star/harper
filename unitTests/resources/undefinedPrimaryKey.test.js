require('../testUtils');
const assert = require('assert');
const { setupTestDBPath } = require('../testUtils');
const { table } = require('#src/resources/databases');
const { setMainIsWorker } = require('#js/server/threads/manageThreads');
const { RequestTarget } = require('#src/resources/RequestTarget');
const { AUTOCAST_COMMON_STRINGS } = require('#src/utility/common_utils');

// Regression test: a PATCH/PUT to /<Resource>/undefined (a common client bug
// where an `id` variable is accidentally undefined and substituted into the URL
// — and also "null", "true", "false", "NaN", etc. via similar coercion mishaps)
// must reject rather than save a record with an invalid primary key.
describe('PATCH/PUT with JS literal string in the URL', () => {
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

	for (const [label, getTable] of [
		['DogInt', () => DogIntTable],
		['DogString', () => DogStringTable],
		['DogAny', () => DogAnyTable],
	]) {
		for (const literal of literals) {
			it(`rejects PATCH to /${label}/${literal}`, async function () {
				const Table = getTable();
				// REST.ts shape: resource.patch(target, request.data, request)
				const target = new RequestTarget(literal);
				await assert.rejects(
					async () => Table.patch(target, { name: 'Fido' }, {}),
					(err) => /invalid primary key/i.test(err.message) && err.message.includes(literal)
				);
			});

			it(`rejects PUT to /${label}/${literal}`, async function () {
				const Table = getTable();
				const target = new RequestTarget(literal);
				await assert.rejects(
					async () => Table.put(target, { name: 'Fido' }, {}),
					(err) => /invalid primary key/i.test(err.message) && err.message.includes(literal)
				);
			});

			it(`rejects DELETE to /${label}/${literal}`, async function () {
				const Table = getTable();
				const target = new RequestTarget(literal);
				await assert.rejects(
					async () => Table.delete(target, {}),
					(err) => /invalid primary key/i.test(err.message) && err.message.includes(literal)
				);
			});
		}
	}

	it('still accepts ordinary primary keys', async function () {
		// Sanity check: the rejection does not block normal PKs.
		const target = new RequestTarget('42');
		await DogIntTable.put(target, { name: 'Rex' }, {});
		const retrieved = await DogIntTable.get(42);
		assert.equal(retrieved.name, 'Rex');
	});
});
