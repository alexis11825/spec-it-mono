```mermaid
flowchart TD
    subgraph Frontend
        A[App Component]
        R[Routes]
        S[Services]
        C[Shared Components]
        F[Feature Modules]
    end
    A --> R
    A --> C
    R --> F
    R --> S
    C -->|used by| F

    subgraph Services[Services]
        Auth[Auth Service]
        Cart[Cart Service]
        Prod[Product Service]
        Order[Order Service]
        Pay[Payment Service]
        User[User Service]
        Loading[Loading Service]
        Odoo[Odoo HTTP Service]
    end
    S --> Auth & Cart & Prod & Order & Pay & User & Loading & Odoo

    subgraph Features ["Feature Modules"]
        AuthM["Auth:login / register"]
        CatalogM["Catalog:list / detail"]
        CartM["Cart"]
        CheckoutM["Checkout"]
        OrdersM["Orders"]
        AccountM["Account"]
    end
    F --> AuthM & CatalogM & CartM & CheckoutM & OrdersM & AccountM

    subgraph Shared[Shared Components]
        Nav[Navbar]
        Footer[Footer]
        Card[Product Card]
        Spinner[Loading Spinner]
        Toastr[Toastr]
        Badge[Badge]
        Back[Back Button]
    end
    C --> Nav & Footer & Card & Spinner & Toastr & Badge & Back

    linkStyle 0,1,2,3 stroke:#2E86C1,stroke-width:2px;
```