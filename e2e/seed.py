"""Create the users and the counterparties that the browser tests need, and nothing else.

Runs in the hgraph_platform_tools environment; see playwright.config.ts. The tests have their own
data rather than the demo data, whose credit limits have fixed expiry dates.
"""

import json
import os
import sys

from hg_oap.credit.credit_limit import CreditLimit, CreditLimitType, CreditStatus, CreditUtilization
from hg_oap.parties.party import LegalEntity, PartyClassification
from hgraph_entitlements import get_db_connection, initialize_db, update_user_role
from hgraph_oms.market_rates import PRICE, MarketRateStore
from hgraph_oms.products import DEFAULT_PRODUCTS, ProductSpec, product_row
from hgraph_static_admin.credit_store import init_credit_db, upsert_credit_limit, upsert_credit_utilization
from hgraph_static_admin.party_store import init_party_db, upsert_legal_entity

COUNTERPARTY = "E2ECO"
NO_LIMIT_COUNTERPARTY = "E2ENOLIMIT"  # known, but with no credit limit
LIMIT = 50_000_000.0

db_dir = sys.argv[1]
os.makedirs(db_dir, exist_ok=True)

# The demo products, two options (one listed on an exchange, one over the counter) and a future with position limits
OPTIONS = (
    ProductSpec(
        name="Henry Hub Option",
        pricing_instrument="option",
        commodity_reference="NATURAL GAS-HENRY HUB-NYMEX",
        currency="USD",
        price_unit="MMBtu",
        asset="NaturalGas",
        exchange="NYMEX",
        contract_code="LN",
        lot_size=10_000.0,
        lot_unit="MMBtu/month",
        exercise_style="European",
    ),
    ProductSpec(
        name="WTI Average Option",
        pricing_instrument="option",
        commodity_reference="OIL-WTI-NYMEX",
        currency="USD",
        price_unit="bbl",
        asset="Oil",
        lot_size=1_000.0,
        lot_unit="bbl/month",
        pricing="average",
        exercise_style="European",
    ),
)
FUTURE = ProductSpec(
    name="Henry Hub Future",
    pricing_instrument="future",
    commodity_reference="NATURAL GAS-HENRY HUB-NYMEX",
    currency="USD",
    price_unit="MMBtu",
    asset="NaturalGas",
    exchange="NYMEX",
    contract_code="NG",
    lot_size=10_000.0,
    lot_unit="MMBtu/month",
    position_limits=(("single_month", 100.0), ("all_months", 150.0)),
)
# One index against another
BASIS = ProductSpec(
    name="Waha Basis",
    pricing_instrument="basis_swap",
    commodity_reference="NATURAL GAS-WAHA-INSIDE FERC",
    basis_reference="NATURAL GAS-HENRY HUB-NYMEX",
    currency="USD",
    price_unit="MMBtu",
    asset="NaturalGas",
    lot_size=10_000.0,
    lot_unit="MMBtu/month",
)
# Delivered physically, at a fixed price and against an index
PHYSICAL = tuple(
    ProductSpec(
        name=name,
        pricing_instrument=priced,
        commodity_reference="NATURAL GAS-HENRY HUB-GAS DAILY",
        currency="USD",
        price_unit="MMBtu",
        asset="NaturalGas",
        delivery_point="Henry Hub",
        delivery_terms="Firm",
    )
    for name, priced in (("Henry Hub Physical", "physical"), ("Henry Hub Physical Index", "physical_index"))
)
with open(os.path.join(db_dir, "products.json"), "w", encoding="utf-8") as file:
    products = [product_row(product) for product in (*DEFAULT_PRODUCTS, *OPTIONS, FUTURE, BASIS, *PHYSICAL)]
    json.dump([{name: value for name, value in product.items() if value} for product in products], file)

party_db = os.path.join(db_dir, "party_data.db")
init_party_db(party_db)
for symbol, name, lei in (
    (COUNTERPARTY, "Browser Test Energy", "529900E2ECOENERGYLEI"),
    (NO_LIMIT_COUNTERPARTY, "Browser Test No Limit", "529900E2ENOLIMIT0LEI"),
):
    upsert_legal_entity(
        party_db,
        LegalEntity(
            symbol=symbol,
            name=name,
            classification=PartyClassification.NON_FINANCIAL_END_USER,
            lei=lei,
            jurisdiction="US",
        ),
    )

credit_db = os.path.join(db_dir, "credit_data.db")
init_credit_db(credit_db)
upsert_credit_limit(
    credit_db,
    CreditLimit(
        counterparty_symbol=COUNTERPARTY,
        limit_type=CreditLimitType.TOTAL,
        limit_amount=LIMIT,
        limit_currency="USD",
        status=CreditStatus.ACTIVE,
    ),
)
upsert_credit_utilization(
    credit_db,
    CreditUtilization(
        counterparty_symbol=COUNTERPARTY,
        utilized_amount=0.0,
        limit_amount=LIMIT,
        available_amount=LIMIT,
        utilization_percentage=0.0,
        as_of_timestamp="2026-01-01T00:00:00+00:00",
    ),
)

# A reference price set by hand, beside the one in the settings (see playwright.config.ts)
MarketRateStore(os.path.join(db_dir, "market_rates.db")).set(PRICE, "TTF Natural Gas", 29.1, set_by="Rae")

connection = get_db_connection()
initialize_db(connection)
update_user_role(connection, "demo", "Trader")
update_user_role(connection, "admin", "Super User")
update_user_role(connection, "sales1", "Sales")
update_user_role(connection, "ai-agent", "AI Agent")
update_user_role(connection, "viewer1", "Read_only")
update_user_role(connection, "compliance1", "Compliance")
update_user_role(connection, "credit1", "Credit Manager")
update_user_role(connection, "senior1", "Senior Management")
connection.close()
