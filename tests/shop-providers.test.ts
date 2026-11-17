import { expect, it, vi } from 'vitest';
import { config } from '../apps/server/src/config';
import { searchCities, warehouses } from '../apps/server/src/shop-providers';

it('searches nationwide settlements and paginates pickup points using provider references', async () => {
  const old = config.NOVA_POSHTA_API_KEY;
  config.NOVA_POSHTA_API_KEY = 'provider-fixture';
  const city = '00000000-0000-4000-8000-000000000001';
  const point = '00000000-0000-4000-8000-000000000002';
  const calls: {calledMethod:string;methodProperties:Record<string,string>}[] = [];
  vi.stubGlobal('fetch', async (_url:string, init:RequestInit) => {
    const request = JSON.parse(String(init.body));
    calls.push(request);
    return Response.json({
      success:true,
      data: request.calledMethod === 'getCities'
        ? [{Ref:city,Description:'Одеса',AreaDescription:'Одеська'}]
        : [{Ref:point,Number:'51',Description:'Відділення № 51',CityDescription:'Одеса'}],
    });
  });
  try {
    const settlements = await searchCities('Одес',2);
    expect(settlements.cities[0]).toMatchObject({ref:city,label:'Одеса',shipping:95});
    expect(calls[0]).toMatchObject({calledMethod:'getCities',methodProperties:{FindByString:'Одес',Page:'2'}});
    const points = await warehouses(city,2);
    expect(points).toMatchObject({cityLabel:'Одеса',shipping:95,points:[{ref:point,number:51}]});
    expect(calls[1]).toMatchObject({calledMethod:'getWarehouses',methodProperties:{CityRef:city,Page:'2'}});
    expect(JSON.stringify(points)).not.toContain(config.NOVA_POSHTA_API_KEY);
  } finally {
    config.NOVA_POSHTA_API_KEY = old;
    vi.unstubAllGlobals();
  }
});
